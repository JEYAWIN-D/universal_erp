import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Cpu,
  Download,
  Factory,
  FileText,
  GitMerge,
  Layers,
  Play,
  Plus,
  Save,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import type {
  DynamicFormField,
  MachineAllocationDTO,
  ProductionBatchDTO,
  ProductionEntryDTO,
  ProductionFormTemplateDTO,
  ProductionPlanDTO,
  ProductionRouteDTO,
} from './productionTypes.js';
import { DynamicFormBuilderTab } from './DynamicFormBuilderTab.js';
import { DynamicFormRenderer } from './DynamicFormRenderer.js';

type ProdSubTab = 'dashboard' | 'forms' | 'routes' | 'planning' | 'machines' | 'execution' | 'reports';

export function UniversalProductionWorkspace({
  token,
  companyId,
  items,
  machines,
  productionOrders,
}: {
  token: string;
  companyId: string;
  items: Array<{ id: string; sku: string; name: string }>;
  machines: Array<{ id: string; code: string; name: string; status: string }>;
  productionOrders: Array<{ id: string; documentNumber: string; status: string; plannedQty: string }>;
}) {
  const qc = useQueryClient();
  const [subTab, setSubTab] = useState<ProdSubTab>('dashboard');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Route builder state
  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [industryType, setIndustryType] = useState('GENERAL');
  const [stageName, setStageName] = useState('');
  const [stageCode, setStageCode] = useState('');
  const [stageFormId, setStageFormId] = useState('');

  // Planning & Batch state
  const [planItemId, setPlanItemId] = useState(items[0]?.id ?? '');
  const [planQty, setPlanQty] = useState('500');
  const [batchOrderId, setBatchOrderId] = useState(productionOrders[0]?.id ?? '');
  const [batchQty, setBatchQty] = useState('100');

  // Machine Allocation state
  const [allocOrderId, setAllocOrderId] = useState(productionOrders[0]?.id ?? '');
  const [allocMachineId, setAllocMachineId] = useState(machines[0]?.id ?? '');
  const [allocStage, setAllocStage] = useState('PROCESSING');
  const [allocShift, setAllocShift] = useState('SHIFT-A');
  const [allocQty, setAllocQty] = useState('100');

  // Operator Execution state
  const [execOrderId, setExecOrderId] = useState(productionOrders[0]?.id ?? '');
  const [execBatchId, setExecBatchId] = useState('');
  const [execMachineId, setExecMachineId] = useState(machines[0]?.id ?? '');
  const [execStage, setExecStage] = useState('PROCESSING');
  const [execShift, setExecShift] = useState('SHIFT-A');
  const [execFormId, setExecFormId] = useState('');
  const [inputQty, setInputQty] = useState('100');
  const [outputQty, setOutputQty] = useState('95');
  const [rejectedQty, setRejectedQty] = useState('3');
  const [wastageQty, setWastageQty] = useState('2');
  const [reworkQty, setReworkQty] = useState('0');
  const [downtimeMin, setDowntimeMin] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [formDataJson, setFormDataJson] = useState<Record<string, unknown>>({});

  // Queries
  const dashQuery = useQuery({
    queryKey: ['up-dashboard'],
    queryFn: () =>
      apiFetch<{
        kpis: Record<string, number>;
        charts: {
          orderProgress: Array<{ name: string; planned: number; produced: number; scrap: number }>;
          stageOutput: Array<{ stage: string; output: number; scrap: number }>;
        };
        recentEntries: ProductionEntryDTO[];
      }>('/api/v1/production/dashboard', { token }),
    enabled: Boolean(token),
  });

  const formsQuery = useQuery({
    queryKey: ['up-forms'],
    queryFn: () => apiFetch<ProductionFormTemplateDTO[]>('/api/v1/production/forms', { token }),
    enabled: Boolean(token),
  });

  const routesQuery = useQuery({
    queryKey: ['up-routes'],
    queryFn: () => apiFetch<ProductionRouteDTO[]>('/api/v1/production/routes', { token }),
    enabled: Boolean(token),
  });

  const plansQuery = useQuery({
    queryKey: ['up-plans'],
    queryFn: () => apiFetch<ProductionPlanDTO[]>('/api/v1/production/plans', { token }),
    enabled: Boolean(token),
  });

  const batchesQuery = useQuery({
    queryKey: ['up-batches'],
    queryFn: () => apiFetch<ProductionBatchDTO[]>('/api/v1/production/batches', { token }),
    enabled: Boolean(token),
  });

  const allocsQuery = useQuery({
    queryKey: ['up-allocations'],
    queryFn: () => apiFetch<MachineAllocationDTO[]>('/api/v1/production/allocations', { token }),
    enabled: Boolean(token),
  });

  const entriesQuery = useQuery({
    queryKey: ['up-entries'],
    queryFn: () => apiFetch<ProductionEntryDTO[]>('/api/v1/production/entries', { token }),
    enabled: Boolean(token),
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['up-dashboard'] });
    void qc.invalidateQueries({ queryKey: ['up-forms'] });
    void qc.invalidateQueries({ queryKey: ['up-routes'] });
    void qc.invalidateQueries({ queryKey: ['up-plans'] });
    void qc.invalidateQueries({ queryKey: ['up-batches'] });
    void qc.invalidateQueries({ queryKey: ['up-allocations'] });
    void qc.invalidateQueries({ queryKey: ['up-entries'] });
    void qc.invalidateQueries({ queryKey: ['operations-summary'] });
  };

  const onErr = (err: unknown) => {
    setSuccess(null);
    setError(err instanceof ApiClientError ? err.problem.detail : 'Operation failed.');
  };

  const createFormMut = useMutation({
    mutationFn: (p: { code: string; name: string; departmentCode?: string; stageCode?: string }) =>
      apiFetch('/api/v1/production/forms', { method: 'POST', token, body: JSON.stringify({ ...p, companyId }) }),
    onSuccess: () => {
      setError(null);
      setSuccess('Production form template created.');
      invalidateAll();
    },
    onError: onErr,
  });

  const saveFieldsMut = useMutation({
    mutationFn: ({ id, fields }: { id: string; fields: DynamicFormField[] }) =>
      apiFetch(`/api/v1/production/forms/${id}/fields`, { method: 'PUT', token, body: JSON.stringify({ fields }) }),
    onSuccess: () => {
      setError(null);
      setSuccess('Form draft fields saved.');
      invalidateAll();
    },
    onError: onErr,
  });

  const publishFormMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/production/forms/${id}/publish`, { method: 'POST', token }),
    onSuccess: () => {
      setError(null);
      setSuccess('Form version published for operators.');
      invalidateAll();
    },
    onError: onErr,
  });

  const dupFormMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/production/forms/${id}/duplicate`, { method: 'POST', token }),
    onSuccess: () => {
      setError(null);
      setSuccess('Form duplicated.');
      invalidateAll();
    },
    onError: onErr,
  });

  const archiveFormMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/production/forms/${id}/archive`, { method: 'PATCH', token }),
    onSuccess: () => {
      setError(null);
      setSuccess('Form archived (historical submissions preserved).');
      invalidateAll();
    },
    onError: onErr,
  });

  const createRouteMut = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/production/routes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          code: routeCode,
          name: routeName,
          industryType,
          stages: [
            {
              seqNo: 10,
              stageCode: stageCode || 'STAGE-1',
              stageName: stageName || 'Primary Processing',
              formTemplateId: stageFormId || undefined,
              qcRequired: true,
            },
          ],
        }),
      }),
    onSuccess: () => {
      setRouteCode('');
      setRouteName('');
      setStageCode('');
      setStageName('');
      setError(null);
      setSuccess('Production route & stage saved.');
      invalidateAll();
    },
    onError: onErr,
  });

  const createPlanMut = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/production/plans', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          itemId: planItemId || items[0]?.id,
          plannedQty: planQty,
          uomCode: 'NOS',
          startDate: new Date().toISOString().slice(0, 10),
          dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
        }),
      }),
    onSuccess: () => {
      setError(null);
      setSuccess('Production plan created.');
      invalidateAll();
    },
    onError: onErr,
  });

  const createBatchMut = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/production/batches', {
        method: 'POST',
        token,
        body: JSON.stringify({
          productionOrderId: batchOrderId || productionOrders[0]?.id,
          plannedQty: batchQty,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setSuccess('Production batch created.');
      invalidateAll();
    },
    onError: onErr,
  });

  const allocMut = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/production/allocations', {
        method: 'POST',
        token,
        body: JSON.stringify({
          productionOrderId: allocOrderId || productionOrders[0]?.id,
          machineId: allocMachineId || machines[0]?.id,
          stageCode: allocStage,
          shiftCode: allocShift,
          plannedQty: allocQty,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setSuccess('Machine allocated to production order.');
      invalidateAll();
    },
    onError: onErr,
  });

  const updateAllocMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'RUNNING' | 'PAUSED' | 'COMPLETED' }) =>
      apiFetch(`/api/v1/production/allocations/${id}/status`, { method: 'PATCH', token, body: JSON.stringify({ status }) }),
    onSuccess: () => invalidateAll(),
    onError: onErr,
  });

  const saveEntryMut = useMutation({
    mutationFn: (status: 'DRAFT' | 'SUBMITTED') => {
      const formObj = (formsQuery.data?.data ?? []).find((f) => f.id === execFormId);
      const pubVer = formObj?.versions?.find((v) => v.status === 'PUBLISHED') ?? formObj?.versions?.[0];
      return apiFetch('/api/v1/production/entries', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          productionOrderId: execOrderId || productionOrders[0]?.id,
          batchId: execBatchId || undefined,
          stageCode: execStage,
          machineId: execMachineId || undefined,
          shiftCode: execShift,
          formVersionId: pubVer?.id,
          inputQty,
          outputQty,
          rejectedQty,
          wastageQty,
          reworkQty,
          downtimeMinutes: Number(downtimeMin || 0),
          formDataJson,
          status,
          remarks,
        }),
      });
    },
    onSuccess: (_, status) => {
      setError(null);
      setSuccess(status === 'SUBMITTED' ? 'Production entry submitted and order progress updated.' : 'Draft production entry saved.');
      invalidateAll();
    },
    onError: onErr,
  });

  const forms = formsQuery.data?.data ?? [];
  const publishedForms = forms.filter((f) => f.status === 'PUBLISHED');
  const selectedExecForm = forms.find((f) => f.id === execFormId) ?? publishedForms[0];
  const selectedExecFields = selectedExecForm?.versions?.[0]?.fieldsJson ?? [];
  const kpis = dashQuery.data?.data?.kpis;
  const entries = entriesQuery.data?.data ?? [];

  function exportEntriesCsv() {
    if (entries.length === 0) return;
    const header = 'id,stageCode,shiftCode,inputQty,outputQty,rejectedQty,wastageQty,reworkQty,downtimeMinutes,status';
    const body = entries
      .map((e) => [e.id, e.stageCode, e.shiftCode, e.inputQty, e.outputQty, e.rejectedQty, e.wastageQty, e.reworkQty, e.downtimeMinutes, e.status].join(','))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'production-entries-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-1.5 shadow-xs">
        {(
          [
            ['dashboard', 'Production Dashboard', Activity],
            ['forms', 'Dynamic Form Builder', FileText],
            ['routes', 'Routes & Stages', GitMerge],
            ['planning', 'Plans & Batches', Layers],
            ['machines', 'Machine Allocation', Cpu],
            ['execution', 'Operator Execution', Play],
            ['reports', 'Efficiency & Reports', BarChart3],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${
              subTab === k ? 'bg-[#064E3B] text-[#FAF7F2] shadow-xs' : 'text-[#465952] hover:bg-[#F4EFE6]'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${subTab === k ? 'text-[#E8A878]' : 'text-[#7A8C84]'}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {success}
        </div>
      )}

      {/* 1. DASHBOARD */}
      {subTab === 'dashboard' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card><div className="text-xs text-[#465952]">Active / Total Orders</div><div className="mt-1 text-2xl font-bold text-[#14241E]">{kpis?.inProgressOrders ?? 0} / {kpis?.totalOrders ?? 0}</div></Card>
            <Card><div className="text-xs text-[#465952]">Planned vs Produced</div><div className="mt-1 text-2xl font-bold text-[#064E3B]">{kpis?.totalProduced ?? 0} / {kpis?.totalPlanned ?? 0}</div></Card>
            <Card><div className="text-xs text-[#465952]">Production Yield / Efficiency</div><div className="mt-1 text-2xl font-bold text-[#B8652B]">{kpis?.yieldPct ?? 100}% • {kpis?.efficiencyPct ?? 0}%</div></Card>
            <Card><div className="text-xs text-[#465952]">Published Forms &amp; Routes</div><div className="mt-1 text-2xl font-bold text-[#14241E]">{kpis?.publishedForms ?? 0} Forms • {kpis?.activeRoutes ?? 0} Routes</div></Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card title="Order Progress (Planned vs Produced vs Scrap)">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashQuery.data?.data?.charts?.orderProgress ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#465952' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#465952' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="planned" fill="#064E3B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="produced" fill="#C26D2D" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="scrap" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Stage-Wise Output &amp; Scrap">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashQuery.data?.data?.charts?.stageOutput ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" vertical={false} />
                    <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#465952' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#465952' }} />
                    <Tooltip />
                    <Bar dataKey="output" fill="#065F46" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="scrap" fill="#B8652B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 2. DYNAMIC FORM BUILDER */}
      {subTab === 'forms' && (
        <DynamicFormBuilderTab
          forms={forms}
          onCreateForm={(p) => createFormMut.mutate(p)}
          onSaveFields={(id, fields) => saveFieldsMut.mutate({ id, fields })}
          onPublish={(id) => publishFormMut.mutate(id)}
          onDuplicate={(id) => dupFormMut.mutate(id)}
          onArchive={(id) => archiveFormMut.mutate(id)}
        />
      )}

      {/* 3. ROUTES & STAGES */}
      {subTab === 'routes' && (
        <div className="space-y-4">
          <Card title="Configure Multi-Stage Production Route">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
              <input value={routeCode} onChange={(e) => setRouteCode(e.target.value)} placeholder="Route Code (RT-TEX-01)" className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs" />
              <input value={routeName} onChange={(e) => setRouteName(e.target.value)} placeholder="Route Name" className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs" />
              <select value={industryType} onChange={(e) => setIndustryType(e.target.value)} className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs">
                {['GENERAL', 'TEXTILE', 'FOOD_TEA', 'ENGINEERING', 'PACKAGING', 'CHEMICAL', 'ASSEMBLY'].map((ind) => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
              <input value={stageCode} onChange={(e) => setStageCode(e.target.value)} placeholder="Stage Code" className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs" />
              <input value={stageName} onChange={(e) => setStageName(e.target.value)} placeholder="Stage Name" className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs" />
              <div className="flex gap-1.5">
                <select value={stageFormId} onChange={(e) => setStageFormId(e.target.value)} className="flex-1 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs">
                  <option value="">Link Dynamic Form...</option>
                  {forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <Button size="sm" disabled={!routeCode.trim() || !routeName.trim()} onClick={() => createRouteMut.mutate()}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </Card>
          <Card title={`Configured Production Routes (${routesQuery.data?.data?.length ?? 0})`}>
            <div className="divide-y divide-[#E5DDD0]/60 text-xs">
              {(routesQuery.data?.data ?? []).map((r) => (
                <div key={r.id} className="py-2.5">
                  <div className="font-semibold text-[#14241E]">{r.code} — {r.name} <span className="ml-2 rounded bg-[#FDF4EC] px-2 py-0.5 text-[10px] text-[#9A4D1A]">{r.industryType}</span></div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {r.stages.map((s) => (
                      <span key={s.id} className="rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[11px]">
                        {s.seqNo}. {s.stageName} ({s.stageCode}) {s.qcRequired ? '• QC' : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 4. PLANS & BATCHES */}
      {subTab === 'planning' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card title="Production Planning">
            <div className="mb-3 flex flex-wrap gap-2">
              <select value={planItemId || items[0]?.id || ''} onChange={(e) => setPlanItemId(e.target.value)} className="flex-1 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs">
                {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
              </select>
              <input type="number" value={planQty} onChange={(e) => setPlanQty(e.target.value)} className="w-24 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs" />
              <Button size="sm" onClick={() => createPlanMut.mutate()}><Plus className="h-3.5 w-3.5" /> Create Plan</Button>
            </div>
            <div className="divide-y divide-[#E5DDD0]/60 text-xs">
              {(plansQuery.data?.data ?? []).map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2">
                  <div><strong>{p.planNumber}</strong> • Qty {p.plannedQty} {p.uomCode}</div>
                  <StatusBadge status="APPROVED" />
                </div>
              ))}
            </div>
          </Card>

          <Card title="Order Batch Splitting">
            <div className="mb-3 flex flex-wrap gap-2">
              <select value={batchOrderId || productionOrders[0]?.id || ''} onChange={(e) => setBatchOrderId(e.target.value)} className="flex-1 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs">
                {productionOrders.map((o) => <option key={o.id} value={o.id}>{o.documentNumber}</option>)}
              </select>
              <input type="number" value={batchQty} onChange={(e) => setBatchQty(e.target.value)} className="w-24 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs" />
              <Button size="sm" disabled={productionOrders.length === 0} onClick={() => createBatchMut.mutate()}><Plus className="h-3.5 w-3.5" /> Split Batch</Button>
            </div>
            <div className="divide-y divide-[#E5DDD0]/60 text-xs">
              {(batchesQuery.data?.data ?? []).map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2">
                  <div><strong>{b.batchNumber}</strong> • Planned {b.plannedQty} • Done {b.completedQty}</div>
                  <StatusBadge status="IN_PROGRESS" />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 5. MULTI-MACHINE ALLOCATION */}
      {subTab === 'machines' && (
        <div className="space-y-4">
          <Card title="Multi-Machine Allocation (with Conflict Guard)">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <select value={allocOrderId || productionOrders[0]?.id || ''} onChange={(e) => setAllocOrderId(e.target.value)} className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                {productionOrders.map((o) => <option key={o.id} value={o.id}>{o.documentNumber}</option>)}
              </select>
              <select value={allocMachineId || machines[0]?.id || ''} onChange={(e) => setAllocMachineId(e.target.value)} className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                {machines.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
              </select>
              <input value={allocStage} onChange={(e) => setAllocStage(e.target.value)} placeholder="Stage" className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs" />
              <select value={allocShift} onChange={(e) => setAllocShift(e.target.value)} className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                {['SHIFT-A', 'SHIFT-B', 'SHIFT-C', 'GENERAL'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="flex gap-1.5">
                <input type="number" value={allocQty} onChange={(e) => setAllocQty(e.target.value)} className="w-20 rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-2 text-xs" />
                <Button size="sm" disabled={productionOrders.length === 0 || machines.length === 0} onClick={() => allocMut.mutate()}>Allocate</Button>
              </div>
            </div>
          </Card>

          <Card title={`Active Machine Board (${allocsQuery.data?.data?.length ?? 0})`}>
            <div className="divide-y divide-[#E5DDD0]/60 text-xs">
              {(allocsQuery.data?.data ?? []).map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <strong>Stage {a.stageCode}</strong> • {a.shiftCode} • Planned {a.plannedQty} • Status: <strong>{a.status}</strong>
                  </div>
                  <div className="flex gap-1.5">
                    {a.status === 'ALLOCATED' && <Button size="sm" variant="secondary" onClick={() => updateAllocMut.mutate({ id: a.id, status: 'RUNNING' })}>Start</Button>}
                    {a.status === 'RUNNING' && <Button size="sm" variant="primary" onClick={() => updateAllocMut.mutate({ id: a.id, status: 'COMPLETED' })}>Complete</Button>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 6. OPERATOR EXECUTION */}
      {subTab === 'execution' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card title="Operator Shop-Floor Entry" className="lg:col-span-7">
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Production Order</label>
                  <select value={execOrderId || productionOrders[0]?.id || ''} onChange={(e) => setExecOrderId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                    {productionOrders.map((o) => <option key={o.id} value={o.id}>{o.documentNumber}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Batch (Optional)</label>
                  <select value={execBatchId} onChange={(e) => setExecBatchId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                    <option value="">All / Order Level</option>
                    {(batchesQuery.data?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.batchNumber}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Machine</label>
                  <select value={execMachineId || machines[0]?.id || ''} onChange={(e) => setExecMachineId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                    {machines.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Stage</label>
                  <input value={execStage} onChange={(e) => setExecStage(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Shift</label>
                  <select value={execShift} onChange={(e) => setExecShift(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                    {['SHIFT-A', 'SHIFT-B', 'SHIFT-C', 'GENERAL'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14241E]">Dynamic Form</label>
                  <select value={selectedExecForm?.id ?? ''} onChange={(e) => setExecFormId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-2 text-xs">
                    <option value="">Standard Entry Only</option>
                    {forms.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.status})</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                <div><label className="text-[11px] font-semibold">Input Qty</label><input type="number" value={inputQty} onChange={(e) => setInputQty(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
                <div><label className="text-[11px] font-semibold">Good Output</label><input type="number" value={outputQty} onChange={(e) => setOutputQty(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
                <div><label className="text-[11px] font-semibold">Rejected</label><input type="number" value={rejectedQty} onChange={(e) => setRejectedQty(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
                <div><label className="text-[11px] font-semibold">Wastage</label><input type="number" value={wastageQty} onChange={(e) => setWastageQty(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
                <div><label className="text-[11px] font-semibold">Rework</label><input type="number" value={reworkQty} onChange={(e) => setReworkQty(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
                <div><label className="text-[11px] font-semibold">Downtime (m)</label><input type="number" value={downtimeMin} onChange={(e) => setDowntimeMin(e.target.value)} className="mt-1 w-full rounded border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-1.5 text-xs" /></div>
              </div>

              {selectedExecFields.length > 0 && (
                <div className="rounded-xl border border-[#E5DDD0] bg-[#FFFDF9] p-3">
                  <div className="mb-2 text-xs font-bold text-[#064E3B]">{selectedExecForm?.name}</div>
                  <DynamicFormRenderer
                    fields={selectedExecFields}
                    values={formDataJson}
                    onChange={setFormDataJson}
                    machines={machines}
                    items={items}
                  />
                </div>
              )}

              <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Operator remarks..." className="w-full rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs" />

              <div className="flex gap-2">
                <Button variant="secondary" disabled={productionOrders.length === 0 || saveEntryMut.isPending} onClick={() => saveEntryMut.mutate('DRAFT')}>
                  <Save className="h-4 w-4" /> Save Draft
                </Button>
                <Button variant="primary" disabled={productionOrders.length === 0 || saveEntryMut.isPending} onClick={() => saveEntryMut.mutate('SUBMITTED')}>
                  <CheckCircle2 className="h-4 w-4" /> Submit Production Entry
                </Button>
              </div>
            </div>
          </Card>

          <Card title={`Recent Production Entries (${entries.length})`} className="lg:col-span-5">
            <div className="max-h-96 divide-y divide-[#E5DDD0]/60 overflow-y-auto text-xs">
              {entries.map((e) => (
                <div key={e.id} className="py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#14241E]">{e.stageCode} • {e.shiftCode}</span>
                    <span className="rounded bg-[#FDF4EC] px-2 py-0.5 text-[10px] font-semibold text-[#9A4D1A]">{e.status}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#465952]">
                    In: {e.inputQty} • Good: {e.outputQty} • Rej: {e.rejectedQty} • Wastage: {e.wastageQty}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 7. EFFICIENCY & REPORTS */}
      {subTab === 'reports' && (
        <Card
          title="Production Efficiency, Wastage &amp; Yield Report"
          actions={
            <Button size="sm" variant="secondary" onClick={exportEntriesCsv} disabled={entries.length === 0}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          }
        >
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3"><div>Production Yield</div><div className="mt-1 text-lg font-bold text-[#064E3B]">{kpis?.yieldPct ?? 100}%</div></div>
            <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3"><div>Rejection %</div><div className="mt-1 text-lg font-bold text-rose-700">{kpis?.rejectionPct ?? 0}%</div></div>
            <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3"><div>Efficiency %</div><div className="mt-1 text-lg font-bold text-[#B8652B]">{kpis?.efficiencyPct ?? 0}%</div></div>
            <div className="rounded-lg border border-[#E5DDD0] bg-[#FAF7F2] p-3"><div>Total Downtime</div><div className="mt-1 text-lg font-bold text-[#14241E]">{kpis?.totalDowntimeMinutes ?? 0} mins</div></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5DDD0] bg-[#FAF7F2] text-[#465952]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Stage</th>
                  <th className="px-3 py-2">Shift</th>
                  <th className="px-3 py-2 text-right">Input</th>
                  <th className="px-3 py-2 text-right">Output</th>
                  <th className="px-3 py-2 text-right">Rejected</th>
                  <th className="px-3 py-2 text-right">Wastage</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DDD0]/60">
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="px-3 py-2">{e.entryDate.slice(0, 10)}</td>
                    <td className="px-3 py-2 font-semibold">{e.stageCode}</td>
                    <td className="px-3 py-2">{e.shiftCode}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.inputQty}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.outputQty}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.rejectedQty}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.wastageQty}</td>
                    <td className="px-3 py-2">{e.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
