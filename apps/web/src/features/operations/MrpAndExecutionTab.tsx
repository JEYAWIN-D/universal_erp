import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { ArrowRightCircle, Cpu, Layers, Play } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface MrpSuggestion {
  id: string;
  itemId: string;
  suggestionType: string;
  grossRequiredQty: string;
  eligibleStockQty: string;
  netRequiredQty: string;
  status: string;
}

interface MrpRun {
  id: string;
  runNumber: string;
  status: string;
  horizonDays: number;
  createdAt: string;
  suggestions: MrpSuggestion[];
}

interface OperationLog {
  id: string;
  productionOrderId: string;
  routingSeqNo: number;
  operationName: string;
  status: string;
  goodQty: string;
  scrapQty: string;
  reworkQty: string;
  downtimeMinutes: number;
}

export function MrpAndExecutionTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [horizonDays, setHorizonDays] = useState('30');
  const [selectedPoId, setSelectedPoId] = useState('');
  const [opName, setOpName] = useState('Spinning / Processing');
  const [goodQty, setGoodQty] = useState('10');
  const [scrapQty, setScrapQty] = useState('0');
  const [reworkQty, setReworkQty] = useState('0');
  const [downtimeMinutes, setDowntimeMinutes] = useState('0');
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
  const opsSummaryQuery = useQuery({
    queryKey: ['operations-summary'],
    queryFn: () =>
      apiFetch<{ productionOrders: Array<{ id: string; documentNumber: string; status: string; consumptionMode?: string }> }>(
        '/api/v1/operations/summary',
        { token },
      ),
    enabled: Boolean(token),
  });
  const mrpQuery = useQuery({
    queryKey: ['mrp-runs'],
    queryFn: () => apiFetch<MrpRun[]>('/api/v1/operations/mrp/runs', { token }),
    enabled: Boolean(token),
  });
  const logsQuery = useQuery({
    queryKey: ['operation-execution-logs'],
    queryFn: () => apiFetch<OperationLog[]>('/api/v1/operations/production-orders/execution-logs', { token }),
    enabled: Boolean(token),
  });

  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';
  const warehouseId = warehousesQuery.data?.data?.[0]?.id ?? '';
  const prodOrders = opsSummaryQuery.data?.data?.productionOrders ?? [];
  const effectivePoId = selectedPoId || prodOrders[0]?.id || '';

  const runMrp = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/mrp/run', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId, warehouseId, horizonDays: Number(horizonDays) || 30 }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['mrp-runs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'MRP run failed.'),
  });

  const convertSuggestion = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/operations/mrp/suggestions/${id}/convert`, { method: 'POST', token }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['mrp-runs'] });
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Conversion failed.'),
  });

  const logOperation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/v1/operations/production-orders/${effectivePoId}/operation-logs`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          routingSeqNo: 10,
          operationName: opName,
          goodQty,
          scrapQty,
          reworkQty,
          downtimeMinutes: Number(downtimeMinutes) || 0,
          complete: true,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operation-execution-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to log operation.'),
  });

  const runs = mrpQuery.data?.data ?? [];
  const logs = logsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Material Requirement Planning (MRP Engine)">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={horizonDays}
              onChange={(e) => setHorizonDays(e.target.value)}
              className="min-h-[44px] w-28 rounded-[6px] border border-slate-200 px-3 text-sm"
              placeholder="Horizon Days"
            />
            <Button
              className="min-h-[44px]"
              disabled={!companyId || !warehouseId || runMrp.isPending}
              onClick={() => runMrp.mutate()}
            >
              <Cpu className="h-4 w-4" aria-hidden="true" />
              <span>{runMrp.isPending ? 'Running MRP...' : 'Run MRP Netting'}</span>
            </Button>
          </div>

          <div className="mt-4 space-y-3">
            {runs.map((run) => (
              <div key={run.id} className="rounded border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-900">{run.runNumber}</span>
                  <StatusBadge status={run.status} />
                </div>
                {run.suggestions.length === 0 ? (
                  <p className="text-xs text-slate-500">No shortages detected for confirmed Sales Orders.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {run.suggestions.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-800">{s.suggestionType}</span>
                          <span className="ml-2 text-slate-500">
                            Net: <strong>{s.netRequiredQty}</strong> (Gross {s.grossRequiredQty})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={s.status} />
                          {s.status === 'PENDING' && (
                            <Button size="sm" onClick={() => convertSuggestion.mutate(s.id)}>
                              <ArrowRightCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Convert</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card title="Shop-Floor Operation Execution & WIP">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={effectivePoId}
              onChange={(e) => setSelectedPoId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Production Order</option>
              {prodOrders.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.documentNumber} ({po.status})
                </option>
              ))}
            </select>
            <input
              value={opName}
              onChange={(e) => setOpName(e.target.value)}
              placeholder="Operation Name"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={goodQty}
              onChange={(e) => setGoodQty(e.target.value)}
              placeholder="Good Qty"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={scrapQty}
              onChange={(e) => setScrapQty(e.target.value)}
              placeholder="Scrap Qty"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={reworkQty}
              onChange={(e) => setReworkQty(e.target.value)}
              placeholder="Rework Qty"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              type="number"
              value={downtimeMinutes}
              onChange={(e) => setDowntimeMinutes(e.target.value)}
              placeholder="Downtime (mins)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!effectivePoId || !opName}
            onClick={() => logOperation.mutate()}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Record Shop-Floor Output</span>
          </Button>

          <div className="mt-4 space-y-2">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-[#1F4E9D]" aria-hidden="true" />
                  <span className="font-medium text-slate-900">
                    Seq #{l.routingSeqNo}: {l.operationName}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-slate-700">
                  <span>Good: {l.goodQty}</span>
                  <span>Scrap: {l.scrapQty}</span>
                  <span>Rework: {l.reworkQty}</span>
                  <span>DT: {l.downtimeMinutes}m</span>
                  <StatusBadge status={l.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
