import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@custom-erp/ui';
import { apiFetch } from '../../lib/api.js';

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
  const balancesQuery = useQuery({
    queryKey: ['inventory-balances'],
    queryFn: () => apiFetch<StockBalanceDTO[]>('/api/v1/inventory/balances', { token }),
    enabled: Boolean(token),
  });

  const balances = balancesQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Inventory &amp; Warehouse</h1>
        <p className="text-sm text-slate-600">
          Real-time stock balances reconciled to the immutable stock ledger, with batch &amp; status dimensions.
        </p>
      </div>

      <Card title="Stock Balances">
        {!token ? (
          <p className="text-sm text-slate-600">
            Authenticate with a tenant JWT to inspect warehouse stock balances.
          </p>
        ) : balances.length === 0 ? (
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
    </div>
  );
}
