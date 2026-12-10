import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { ArrowRightLeft, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface StockBalanceDTO {
  id: string;
  warehouseId: string;
  itemId: string;
  batchNo: string;
  stockStatus: string;
  qtyOnHand: string;
  avgUnitCost: string;
}

export function InventoryWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [fromWh, setFromWh] = useState('');
  const [toWh, setToWh] = useState('');
  const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState('1');
  const [adjWh, setAdjWh] = useState('');
  const [adjItem, setAdjItem] = useState('');
  const [adjDelta, setAdjDelta] = useState('1');
  const [adjReason, setAdjReason] = useState('Physical stock count variance');
  const [binWh, setBinWh] = useState('');
  const [zoneCode, setZoneCode] = useState('ZONE-A');
  const [aisleCode, setAisleCode] = useState('A1');
  const [rackCode, setRackCode] = useState('R1');
  const [binCode, setBinCode] = useState('');
  const [pickWh, setPickWh] = useState('');
  const [pickSoId, setPickSoId] = useState('');
  const [reconcileResult, setReconcileResult] = useState<{ balanceTotal: string; ledgerTotal: string; reconciled: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const balancesQuery = useQuery({
    queryKey: ['inventory-balances'],
    queryFn: () => apiFetch<StockBalanceDTO[]>('/api/v1/inventory/balances', { token }),
    enabled: Boolean(token),
  });
  const warehousesQuery = useQuery({
    queryKey: ['inventory-warehouses'],
    queryFn: () => apiFetch<Array<{ id: string; code: string; name: string }>>('/api/v1/inventory/warehouses', { token }),
    enabled: Boolean(token),
  });
  const itemsQuery = useQuery({
    queryKey: ['org-items'],
    queryFn: () => apiFetch<Array<{ id: string; sku: string; name: string }>>('/api/v1/org/items', { token }),
    enabled: Boolean(token),
  });
  const binsQuery = useQuery({
    queryKey: ['inventory-bins'],
    queryFn: () =>
      apiFetch<Array<{ id: string; warehouseId: string; zoneCode: string; aisleCode: string | null; rackCode: string | null; binCode: string }>>(
        '/api/v1/inventory/bins',
        { token },
      ),
    enabled: Boolean(token),
  });
  const salesOrdersQuery = useQuery({
    queryKey: ['sales-orders'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string }>>('/api/v1/sales/orders', { token }),
    enabled: Boolean(token),
  });
  const pickListsQuery = useQuery({
    queryKey: ['inventory-pick-lists'],
    queryFn: () => apiFetch<Array<{ id: string; documentNumber: string; status: string; salesOrderId: string }>>('/api/v1/inventory/pick-lists', { token }),
    enabled: Boolean(token),
  });

  const createPickList = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/inventory/pick-lists', {
        method: 'POST',
        token,
        body: JSON.stringify({
          warehouseId: pickWh || warehouses[0]?.id,
          salesOrderId: pickSoId || salesOrdersQuery.data?.data?.[0]?.id,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-pick-lists'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create pick list.'),
  });

  const completePickList = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/v1/inventory/pick-lists/${id}/complete`, { method: 'POST', token }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['inventory-pick-lists'] }),
  });

  const createBin = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/inventory/bins', {
        method: 'POST',
        token,
        body: JSON.stringify({
          warehouseId: binWh || warehouses[0]?.id,
          zoneCode,
          aisleCode,
          rackCode,
          binCode,
        }),
      }),
    onSuccess: () => {
      setBinCode('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-bins'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create bin.'),
  });

  const warehouses = warehousesQuery.data?.data ?? [];
  const items = itemsQuery.data?.data ?? [];
  const balances = balancesQuery.data?.data ?? [];

  const transfer = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/inventory/transfers', {
        method: 'POST',
        token,
        body: JSON.stringify({
          fromWarehouseId: fromWh || warehouses[0]?.id,
          toWarehouseId: toWh || warehouses[1]?.id || warehouses[0]?.id,
          itemId: itemId || items[0]?.id,
          batchNo: '',
          quantity: qty,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-balances'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Transfer failed.'),
  });

  const adjust = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/inventory/adjustments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          warehouseId: adjWh || warehouses[0]?.id,
          itemId: adjItem || items[0]?.id,
          qtyDelta: adjDelta,
          reason: adjReason,
        }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['inventory-balances'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Adjustment failed.'),
  });

  const runReconcile = async () => {
    const wh = adjWh || warehouses[0]?.id;
    const it = adjItem || items[0]?.id;
    if (!wh || !it) return;
    try {
      const res = await apiFetch<{ balanceTotal: string; ledgerTotal: string; reconciled: boolean }>(
        `/api/v1/inventory/reconcile?warehouseId=${wh}&itemId=${it}`,
        { token },
      );
      setReconcileResult(res.data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.problem.detail : 'Reconciliation failed.');
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Inventory &amp; Warehouse</h1>
        <p className="text-sm text-slate-600">
          Real-time stock balances reconciled to the immutable stock ledger, with batch &amp; IN_TRANSIT transfers.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Warehouse Stock Transfer (to IN_TRANSIT)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select value={fromWh || warehouses[0]?.id || ''} onChange={(e) => setFromWh(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>From: {w.name}</option>)}
          </select>
          <select value={toWh || warehouses[1]?.id || ''} onChange={(e) => setToWh(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>To: {w.name}</option>)}
          </select>
          <select value={itemId || items[0]?.id || ''} onChange={(e) => setItemId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
          </select>
          <input type="number" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <Button onClick={() => transfer.mutate()} disabled={warehouses.length < 2 || items.length === 0}>
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            <span>Transfer</span>
          </Button>
        </div>
      </Card>

      <Card title="Stock Adjustment &amp; Physical Count Reconciliation">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <select value={adjWh || warehouses[0]?.id || ''} onChange={(e) => setAdjWh(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <select value={adjItem || items[0]?.id || ''} onChange={(e) => setAdjItem(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
          </select>
          <input type="number" step="0.01" value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} placeholder="Qty Delta (+/-)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-right text-sm tabular-nums" />
          <input value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Adjustment Reason" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <Button onClick={() => adjust.mutate()} disabled={warehouses.length === 0 || items.length === 0 || adjReason.trim().length < 3}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Post Adjustment</span>
          </Button>
          <Button variant="secondary" onClick={runReconcile} disabled={warehouses.length === 0 || items.length === 0}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Verify Count</span>
          </Button>
        </div>
        {reconcileResult && (
          <div className={`mt-3 rounded-[6px] border px-3 py-2 text-xs ${reconcileResult.reconciled ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
            Balance Total: <strong className="tabular-nums">{reconcileResult.balanceTotal}</strong> • Stock Ledger Total:{' '}
            <strong className="tabular-nums">{reconcileResult.ledgerTotal}</strong> • Status:{' '}
            <strong>{reconcileResult.reconciled ? 'RECONCILED' : 'MISMATCH'}</strong>
          </div>
        )}
      </Card>

      <Card title="Stock Balances">
        {balances.length === 0 ? (
          <p className="text-sm text-slate-600">No stock balances recorded yet. Post a GRN to receive inventory.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Item ID</th>
                  <th className="px-3 py-2">Batch</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Qty On Hand</th>
                  <th className="px-3 py-2 text-right">Avg Unit Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono text-xs">{b.itemId}</td>
                    <td className="px-3 py-2 text-xs">{b.batchNo || '—'}</td>
                    <td className="px-3 py-2 text-xs font-medium">{b.stockStatus}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{b.qtyOnHand}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{b.avgUnitCost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Warehouse Zones, Aisles, Racks &amp; Bins">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <select value={binWh || warehouses[0]?.id || ''} onChange={(e) => setBinWh(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <input value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} placeholder="Zone (ZONE-A)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={aisleCode} onChange={(e) => setAisleCode(e.target.value)} placeholder="Aisle (A1)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={rackCode} onChange={(e) => setRackCode(e.target.value)} placeholder="Rack (R1)" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <input value={binCode} onChange={(e) => setBinCode(e.target.value)} placeholder="Bin Code (BIN-01) *" className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm" />
          <Button onClick={() => createBin.mutate()} disabled={warehouses.length === 0 || binCode.trim().length < 2}>
            <span>Add Bin</span>
          </Button>
        </div>
        {(binsQuery.data?.data ?? []).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {(binsQuery.data?.data ?? []).map((b) => (
              <span key={b.id} className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-700">
                {b.zoneCode}/{b.aisleCode ?? '-'}/{b.rackCode ?? '-'}/{b.binCode}
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card title="WMS Pick Lists &amp; Pick Confirmation">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select value={pickWh || warehouses[0]?.id || ''} onChange={(e) => setPickWh(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <select value={pickSoId || salesOrdersQuery.data?.data?.[0]?.id || ''} onChange={(e) => setPickSoId(e.target.value)} className="rounded-[6px] border border-slate-200 px-2.5 py-2 text-sm">
            {(salesOrdersQuery.data?.data ?? []).length === 0 ? <option value="">No Sales Orders</option> : (salesOrdersQuery.data?.data ?? []).map((so) => <option key={so.id} value={so.id}>{so.documentNumber}</option>)}
          </select>
          <Button onClick={() => createPickList.mutate()} disabled={warehouses.length === 0 || (salesOrdersQuery.data?.data ?? []).length === 0}>
            <span>Create Pick List</span>
          </Button>
        </div>
        {(pickListsQuery.data?.data ?? []).length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {(pickListsQuery.data?.data ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2">
                <span className="font-medium">{p.documentNumber} • {p.status}</span>
                {p.status !== 'PICKED' && (
                  <Button size="sm" variant="secondary" onClick={() => completePickList.mutate(p.id)}>Confirm Picked</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
