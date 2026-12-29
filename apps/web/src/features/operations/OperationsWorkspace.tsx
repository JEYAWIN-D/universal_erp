import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { PackagePlus, Factory, ShieldCheck, Truck, Check, Scale, Cpu, Calculator, FileText } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
import { WeighbridgeWorkspace } from './WeighbridgeWorkspace.js';
import { MrpAndExecutionTab } from './MrpAndExecutionTab.js';
import { QualityAndDispatchTab } from './QualityAndDispatchTab.js';
import { CostingAndLabourTab } from './CostingAndLabourTab.js';
import { UniversalProductionWorkspace } from './UniversalProductionWorkspace.js';

const DISPATCH_STAGES = [
  '1. Picked',
  '2. Packed (Serialized Carton/Pallet)',
  '3. QC Passed (Quarantine → Available)',
  '4. Gate Pass',
  '5. Dispatched (E-Way Bill)',
  '6. Delivered (POD)',
];

export function OperationsWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [opsTab, setOpsTab] = useState<'universal' | 'ops' | 'weighbridge' | 'mrp' | 'qc' | 'costing'>('universal');
  const [serialNo, setSerialNo] = useState('');
  const [prodQty, setProdQty] = useState('10');
  const [bomId, setBomId] = useState('');
  const [qcSampleQty, setQcSampleQty] = useState('5');
  const [qcResult, setQcResult] = useState<'PASSED' | 'REJECTED'>('PASSED');
  const [qcItemId, setQcItemId] = useState('');
  const [dispatchSoId, setDispatchSoId] = useState('');
  const [bomItemId, setBomItemId] = useState('');
  const [bomVersionCode, setBomVersionCode] = useState('BOM-V1');
  const [wcCode, setWcCode] = useState('');
  const [wcName, setWcName] = useState('');
  const [machCode, setMachCode] = useState('');
  const [machName, setMachName] = useState('');
  const [rtBomId, setRtBomId] = useState('');
  const [rtWcId, setRtWcId] = useState('');
  const [rtOpName, setRtOpName] = useState('');
  const [rtSeqNo, setRtSeqNo] = useState('10');
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const warehousesQuery = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/inventory/warehouses', { token }),
    enabled: Boolean(token),
  });
  const itemsQuery = useQuery({
    queryKey: ['org-items'],
    queryFn: () => apiFetch<Array<{ id: string; sku: string; name: string }>>('/api/v1/org/items', { token }),
    enabled: Boolean(token),
  });
  const salesOrdersQuery = useQuery({
    queryKey: ['sales-orders'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string }>>('/api/v1/sales/orders', { token }),
    enabled: Boolean(token),
  });
  const wcQuery = useQuery({
    queryKey: ['ops-work-centres'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string; machines: Array<{ id: string; code: string; name: string; status: string }> }>>('/api/v1/operations/work-centres', { token }),
    enabled: Boolean(token),
  });
  const routingsQuery = useQuery({
    queryKey: ['ops-routings'],
    queryFn: () => apiFetch<Array<{ id: string; bomVersionId: string; seqNo: number; operationName: string; workCentreId: string }>>('/api/v1/operations/routings', { token }),
    enabled: Boolean(token),
  });

  const summaryQuery = useQuery({
    queryKey: ['operations-summary'],
    queryFn: () =>
      apiFetch<{
        productionOrders: Array<{ id: string; documentNumber: string; status: string; plannedQty: string }>;
        containers: Array<{ id: string; serialNo: string; containerType: string; reprintCount: number }>;
        shipments: Array<{ id: string; documentNumber: string; stage: string }>;
        boms?: Array<{ id: string; versionCode: string }>;
        qcInspections?: Array<{ id: string; itemId: string; sampleQty: string; result: string }>;
      }>('/api/v1/operations/summary', { token }),
    enabled: Boolean(token),
  });

  const createContainer = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/packing-containers', {
        method: 'POST',
        token,
        body: JSON.stringify({ containerType: 'CARTON', serialNo, labelFormat: 'ZPL' }),
      }),
    onSuccess: () => {
      setSerialNo('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create container.'),
  });

  const companies = companiesQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data?.data ?? [];
  const items = itemsQuery.data?.data ?? [];
  const salesOrders = salesOrdersQuery.data?.data ?? [];
  const summary = summaryQuery.data?.data;
  const boms = summary?.boms ?? [];
  const workCentres = wcQuery.data?.data ?? [];
  const routings = routingsQuery.data?.data ?? [];

  const createWorkCentre = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/work-centres', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId: companies[0]?.id, code: wcCode, name: wcName, hourlyRate: '250.00' }),
      }),
    onSuccess: () => {
      setWcCode('');
      setWcName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['ops-work-centres'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create work centre.'),
  });

  const createMachine = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/machines', {
        method: 'POST',
        token,
        body: JSON.stringify({ workCentreId: rtWcId || workCentres[0]?.id, code: machCode, name: machName }),
      }),
    onSuccess: () => {
      setMachCode('');
      setMachName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['ops-work-centres'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create machine.'),
  });

  const createRouting = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/routings', {
        method: 'POST',
        token,
        body: JSON.stringify({
          bomVersionId: rtBomId || boms[0]?.id,
          seqNo: Number(rtSeqNo) || 10,
          operationName: rtOpName,
          workCentreId: rtWcId || workCentres[0]?.id,
          setupMinutes: 15,
          runMinutesPerUnit: '2.50',
        }),
      }),
    onSuccess: () => {
      setRtOpName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['ops-routings'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to add routing step.'),
  });

  const createBom = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/boms', {
        method: 'POST',
        token,
        body: JSON.stringify({
          finishedItemId: bomItemId || items[0]?.id,
          versionCode: bomVersionCode,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create BOM version.'),
  });

  const createProdOrder = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/production-orders', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          warehouseId: warehouses[0]?.id,
          bomVersionId: bomId || boms[0]?.id,
          plannedQty: prodQty,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create production order.'),
  });

  const completeProdOrder = useMutation({
    mutationFn: (po: { id: string; plannedQty: string }) =>
      apiFetch(`/api/v1/operations/production-orders/${po.id}/complete`, {
        method: 'POST',
        token,
        body: JSON.stringify({ producedQty: po.plannedQty, scrapQty: '0', laborCost: '0', overheadCost: '0' }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to complete production order.'),
  });

  const recordQc = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/qc-inspections', {
        method: 'POST',
        token,
        body: JSON.stringify({
          warehouseId: warehouses[0]?.id,
          itemId: qcItemId || items[0]?.id,
          batchNo: '',
          sampleQty: qcSampleQty,
          result: qcResult,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to record QC inspection.'),
  });

  const createDispatch = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/dispatches', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId: companies[0]?.id,
          salesOrderId: dispatchSoId || salesOrders[0]?.id,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create dispatch.'),
  });

  const advanceDispatch = useMutation({
    mutationFn: (s: { id: string; stage: string }) => {
      const nextMap: Record<string, string> = {
        PICKED: 'PACKED',
        PACKED: 'QC_PASSED',
        QC_PASSED: 'GATE_PASS',
        GATE_PASS: 'DISPATCHED',
        DISPATCHED: 'DELIVERED',
      };
      return apiFetch(`/api/v1/operations/dispatches/${s.id}/advance`, {
        method: 'POST',
        token,
        body: JSON.stringify({ stage: nextMap[s.stage] ?? 'DELIVERED' }),
      });
    },
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to advance dispatch.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Manufacturing Operations, QC, Weighbridge &amp; Dispatch</h1>
          <p className="text-sm text-slate-600">
            BOM-snapshotted Production Orders, Weighbridge Gate &amp; Scale Capture, QC transitions, Packing, and Dispatch.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={opsTab === 'universal' ? 'primary' : 'secondary'} onClick={() => setOpsTab('universal')}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Universal Production &amp; Forms</span>
          </Button>
          <Button size="sm" variant={opsTab === 'ops' ? 'primary' : 'secondary'} onClick={() => setOpsTab('ops')}>
            <Factory className="h-4 w-4" aria-hidden="true" />
            <span>Production, QC &amp; Dispatch</span>
          </Button>
          <Button size="sm" variant={opsTab === 'weighbridge' ? 'primary' : 'secondary'} onClick={() => setOpsTab('weighbridge')}>
            <Scale className="h-4 w-4" aria-hidden="true" />
            <span>Weighbridge &amp; Gate</span>
          </Button>
          <Button size="sm" variant={opsTab === 'mrp' ? 'primary' : 'secondary'} onClick={() => setOpsTab('mrp')}>
            <Cpu className="h-4 w-4" aria-hidden="true" />
            <span>MRP &amp; Shop Floor</span>
          </Button>
          <Button size="sm" variant={opsTab === 'qc' ? 'primary' : 'secondary'} onClick={() => setOpsTab('qc')}>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>QC, NCR &amp; Dispatch</span>
          </Button>
          <Button size="sm" variant={opsTab === 'costing' ? 'primary' : 'secondary'} onClick={() => setOpsTab('costing')}>
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Costing &amp; Labour</span>
          </Button>
        </div>
      </div>

      {opsTab === 'universal' ? (
        <UniversalProductionWorkspace
          token={token}
          companyId={companies[0]?.id ?? ''}
          items={items}
          machines={workCentres.flatMap((w) => w.machines)}
          productionOrders={summary?.productionOrders ?? []}
        />
      ) : opsTab === 'weighbridge' ? (
        <WeighbridgeWorkspace token={token} />
      ) : opsTab === 'mrp' ? (
        <MrpAndExecutionTab token={token} />
      ) : opsTab === 'qc' ? (
        <QualityAndDispatchTab token={token} />
      ) : opsTab === 'costing' ? (
        <CostingAndLabourTab token={token} />
      ) : (
        <>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Sales Order to Delivery Chain">
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {DISPATCH_STAGES.map((stage) => (
            <li key={stage} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-800">
              {stage}
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card title="Bill of Materials (BOM Versions)">
          <div className="flex flex-wrap gap-2">
            <select value={bomItemId || items[0]?.id || ''} onChange={(e) => setBomItemId(e.target.value)} className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
            </select>
            <input value={bomVersionCode} onChange={(e) => setBomVersionCode(e.target.value)} placeholder="BOM-V1" className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
            <Button onClick={() => createBom.mutate()} disabled={items.length === 0 || bomVersionCode.trim().length < 2}>
              <span>Create BOM</span>
            </Button>
          </div>
        </Card>

        <Card title="Generate Serialized Packing Label (ZPL)">
          <div className="flex gap-2">
            <input
              value={serialNo}
              onChange={(e) => setSerialNo(e.target.value)}
              placeholder="Serial # (e.g. CTN-2026-0001)"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <Button onClick={() => createContainer.mutate()} disabled={serialNo.length < 4}>
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Pack Carton</span>
            </Button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {(summary?.containers ?? []).map((c) => (
              <li key={c.id} className="flex justify-between py-1.5">
                <span className="font-mono font-medium">{c.serialNo}</span>
                <span className="text-slate-500">{c.containerType} • Reprints: {c.reprintCount}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Production Orders (BOM Backflush &amp; WIP)">
          <div className="flex flex-wrap gap-2">
            <select value={bomId || boms[0]?.id || ''} onChange={(e) => setBomId(e.target.value)} className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {boms.length === 0 ? <option value="">No BOM versions seeded</option> : boms.map((b) => <option key={b.id} value={b.id}>{b.versionCode}</option>)}
            </select>
            <input type="number" step="0.01" value={prodQty} onChange={(e) => setProdQty(e.target.value)} className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm tabular-nums" />
            <Button onClick={() => createProdOrder.mutate()} disabled={boms.length === 0 || warehouses.length === 0 || companies.length === 0}>
              <Factory className="h-4 w-4" aria-hidden="true" />
              <span>Start Order</span>
            </Button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {(summary?.productionOrders ?? []).map((po) => (
              <li key={po.id} className="flex items-center justify-between py-1.5">
                <span className="font-medium text-slate-800">{po.documentNumber} ({po.status})</span>
                {po.status !== 'COMPLETED' && (
                  <Button size="sm" variant="secondary" onClick={() => completeProdOrder.mutate(po)}>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Complete</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Quality Control Inspection (Quarantine → Available)">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select value={qcItemId || items[0]?.id || ''} onChange={(e) => setQcItemId(e.target.value)} className="sm:col-span-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
            </select>
            <input type="number" step="0.01" value={qcSampleQty} onChange={(e) => setQcSampleQty(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm tabular-nums" />
            <select value={qcResult} onChange={(e) => setQcResult(e.target.value as 'PASSED' | 'REJECTED')} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              <option value="PASSED">PASSED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>
          <div className="mt-2 flex justify-end">
            <Button size="sm" onClick={() => recordQc.mutate()} disabled={items.length === 0 || warehouses.length === 0}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Record QC</span>
            </Button>
          </div>
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {(summary?.qcInspections ?? []).map((qc) => (
              <li key={qc.id} className="flex justify-between py-1">
                <span>Sample: {qc.sampleQty}</span>
                <span className={qc.result === 'PASSED' ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>{qc.result}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Dispatch &amp; Gate Pass Chain">
          <div className="flex gap-2">
            <select value={dispatchSoId || salesOrders[0]?.id || ''} onChange={(e) => setDispatchSoId(e.target.value)} className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {salesOrders.length === 0 ? <option value="">No Sales Orders</option> : salesOrders.map((so) => <option key={so.id} value={so.id}>{so.documentNumber}</option>)}
            </select>
            <Button onClick={() => createDispatch.mutate()} disabled={salesOrders.length === 0 || companies.length === 0}>
              <Truck className="h-4 w-4" aria-hidden="true" />
              <span>Create Dispatch</span>
            </Button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {(summary?.shipments ?? []).map((s) => (
              <li key={s.id} className="flex items-center justify-between py-1.5">
                <span className="font-medium text-slate-800">{s.documentNumber} • {s.stage}</span>
                {s.stage !== 'DELIVERED' && (
                  <Button size="sm" variant="secondary" onClick={() => advanceDispatch.mutate(s)}>
                    Advance
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Work Centres &amp; Machines">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input value={wcCode} onChange={(e) => setWcCode(e.target.value)} placeholder="WC Code (WC-01)" className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input value={wcName} onChange={(e) => setWcName(e.target.value)} placeholder="Work Centre Name" className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
              <Button size="sm" onClick={() => createWorkCentre.mutate()} disabled={!companies[0]?.id || wcCode.trim().length < 2 || wcName.trim().length < 2}>Add WC</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={rtWcId || workCentres[0]?.id || ''} onChange={(e) => setRtWcId(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
                {workCentres.length === 0 ? <option value="">No Work Centres</option> : workCentres.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
              <input value={machCode} onChange={(e) => setMachCode(e.target.value)} placeholder="Machine Code" className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input value={machName} onChange={(e) => setMachName(e.target.value)} placeholder="Machine Name" className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
              <Button size="sm" variant="secondary" onClick={() => createMachine.mutate()} disabled={workCentres.length === 0 || machCode.trim().length < 2 || machName.trim().length < 2}>Add Machine</Button>
            </div>
            <ul className="divide-y divide-slate-100 text-xs">
              {workCentres.map((w) => (
                <li key={w.id} className="py-1.5">
                  <strong>{w.code} — {w.name}</strong> ({w.machines.length} machines)
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Production Routing Operations">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select value={rtBomId || boms[0]?.id || ''} onChange={(e) => setRtBomId(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm">
              {boms.map((b) => <option key={b.id} value={b.id}>{b.versionCode}</option>)}
            </select>
            <input type="number" value={rtSeqNo} onChange={(e) => setRtSeqNo(e.target.value)} placeholder="Seq #" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm tabular-nums" />
            <input value={rtOpName} onChange={(e) => setRtOpName(e.target.value)} placeholder="Operation (e.g. Blending)" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm" />
            <Button size="sm" onClick={() => createRouting.mutate()} disabled={boms.length === 0 || workCentres.length === 0 || rtOpName.trim().length < 2}>Add Step</Button>
          </div>
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {routings.map((r) => (
              <li key={r.id} className="flex justify-between py-1">
                <span>Seq #{r.seqNo}: <strong>{r.operationName}</strong></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
        </>
      )}
    </div>
  );
}
