import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Truck } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface NcrItem {
  id: string;
  ncrNumber: string;
  qty: string;
  rootCause: string | null;
  correctiveAction: string | null;
  status: string;
}

export function QualityAndDispatchTab({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<'INCOMING' | 'IN_PROCESS' | 'FINAL' | 'PACKING' | 'PRE_DISPATCH' | 'RETURN'>('INCOMING');
  const [result, setResult] = useState<'PASSED' | 'CONDITIONAL' | 'REJECTED' | 'REWORK'>('PASSED');
  const [itemId, setItemId] = useState('');
  const [sampleQty, setSampleQty] = useState('10');
  const [rootCause, setRootCause] = useState('');
  const [soId, setSoId] = useState('');
  const [dispatchQty, setDispatchQty] = useState('5');
  const [vehicleNo, setVehicleNo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/api/v1/org/companies', { token }),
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
  const ncrsQuery = useQuery({
    queryKey: ['qc-ncrs'],
    queryFn: () => apiFetch<NcrItem[]>('/api/v1/operations/qc/ncrs', { token }),
    enabled: Boolean(token),
  });

  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';
  const warehouseId = warehousesQuery.data?.data?.[0]?.id ?? '';
  const items = itemsQuery.data?.data ?? [];
  const salesOrders = salesOrdersQuery.data?.data ?? [];
  const effectiveItemId = itemId || items[0]?.id || '';
  const effectiveSoId = soId || salesOrders[0]?.id || '';

  const inspectMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/qc/inspect-transition', {
        method: 'POST',
        token,
        body: JSON.stringify({
          warehouseId,
          itemId: effectiveItemId,
          sampleQty,
          stage,
          result,
          rootCause: rootCause || undefined,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setRootCause('');
      void queryClient.invalidateQueries({ queryKey: ['qc-ncrs'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-balances'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'QC inspection failed.'),
  });

  const closeNcrMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/operations/qc/ncrs/${id}/capa`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ correctiveAction: 'Verified & closed via QA', status: 'CLOSED' }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['qc-ncrs'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'NCR update failed.'),
  });

  const partialDispatchMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/operations/dispatches/partial', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          salesOrderId: effectiveSoId,
          dispatchedQty: dispatchQty,
          vehicleNo: vehicleNo || undefined,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['operations-summary'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Partial dispatch failed.'),
  });

  const ncrs = ncrsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="6-Stage Quality Control & Auto Stock Transition">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as typeof stage)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="INCOMING">Incoming Material QC</option>
              <option value="IN_PROCESS">In-Process Production QC</option>
              <option value="FINAL">Finished Goods Final QC</option>
              <option value="PACKING">Packing QC</option>
              <option value="PRE_DISPATCH">Pre-Dispatch QC</option>
              <option value="RETURN">Customer Return QC</option>
            </select>
            <select
              value={result}
              onChange={(e) => setResult(e.target.value as typeof result)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="PASSED">PASSED (Release to Available)</option>
              <option value="CONDITIONAL">CONDITIONAL (Release with Note)</option>
              <option value="REJECTED">REJECTED (Block &amp; Open NCR)</option>
              <option value="REWORK">REWORK (Hold &amp; Open NCR)</option>
            </select>
            <select
              value={effectiveItemId}
              onChange={(e) => setItemId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Item</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.sku} — {i.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={sampleQty}
              onChange={(e) => setSampleQty(e.target.value)}
              placeholder="Sample / Lot Qty"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="Root Cause / Inspection Note"
              className="sm:col-span-2 min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!warehouseId || !effectiveItemId}
            onClick={() => inspectMutation.mutate()}
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Record QC &amp; Transition Stock</span>
          </Button>
        </Card>

        <Card title="Partial Dispatch & Gate Pass (Over-Dispatch Guard)">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={effectiveSoId}
              onChange={(e) => setSoId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Sales Order</option>
              {salesOrders.map((so) => (
                <option key={so.id} value={so.id}>
                  {so.documentNumber}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={dispatchQty}
              onChange={(e) => setDispatchQty(e.target.value)}
              placeholder="Dispatch Qty"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              placeholder="Vehicle No (optional)"
              className="sm:col-span-2 min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!companyId || !effectiveSoId}
            onClick={() => partialDispatchMutation.mutate()}
          >
            <Truck className="h-4 w-4" aria-hidden="true" />
            <span>Issue Gate Pass &amp; Dispatch</span>
          </Button>
        </Card>
      </div>

      <Card title={`Non-Conformance Reports & CAPA (${ncrs.length})`}>
        {ncrs.length === 0 ? (
          <p className="text-sm text-slate-600">No open NCRs.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {ncrs.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span className="font-mono font-semibold text-slate-900">{n.ncrNumber}</span>
                  <span>Qty: {n.qty}</span>
                  {n.rootCause && <span className="text-slate-600">— {n.rootCause}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={n.status} />
                  {n.status !== 'CLOSED' && (
                    <Button size="sm" onClick={() => closeNcrMutation.mutate(n.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verify &amp; Close CAPA</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
