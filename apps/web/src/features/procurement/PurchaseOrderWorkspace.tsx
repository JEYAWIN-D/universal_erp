import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Card, StatusBadge, type StatusKind } from '@custom-erp/ui';
import { Plus, Send, Check, X, BookCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';
import { useUiStore } from '../../store/ui.store.js';

interface PurchaseOrderDTO {
  id: string;
  draftNumber: string;
  documentNumber: string | null;
  status: StatusKind;
  totalAmount: string;
  currencyCode: string;
  orderDate: string;
  version: number;
  notes: string | null;
}

export function PurchaseOrderWorkspace({ token }: { token: string }) {
  const { t } = useTranslation();
  const density = useUiStore((s) => s.density);
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');

  const listQuery = useQuery({
    queryKey: ['purchase-orders', statusFilter],
    queryFn: () =>
      apiFetch<PurchaseOrderDTO[]>(
        `/api/v1/purchase-orders${statusFilter ? `?filter[status]=${statusFilter}` : ''}`,
        { token },
      ),
    enabled: Boolean(token),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: string; body?: unknown }) =>
      apiFetch(`/api/v1/purchase-orders/${id}/${action}`, {
        method: 'POST',
        token,
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
  });

  const orders = listQuery.data?.data ?? [];
  const selected = orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;
  const rowPy = density === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t('po.title')}</h1>
          <p className="text-sm text-slate-600">
            Create, approve, and post Purchase Orders with full audit trail and ledger balance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="POSTED">Posted</option>
          </select>
          <Button variant="primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('po.newAction')}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Purchase Orders" className="lg:col-span-2">
          {!token ? (
            <div className="rounded-md bg-slate-50 p-6 text-center text-sm text-slate-600">
              Sign in with a tenant JWT to load live Purchase Orders from <code>/api/v1/purchase-orders</code>.
            </div>
          ) : listQuery.isLoading ? (
            <div className="space-y-2">
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
            </div>
          ) : listQuery.isError ? (
            <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
              Failed to load Purchase Orders. Check API connectivity and token.
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-md bg-slate-50 p-6 text-center text-sm text-slate-600">
              No Purchase Orders found. Create your first Purchase Order to start the workflow.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Number</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {orders.map((po) => (
                    <tr
                      key={po.id}
                      onClick={() => setSelectedId(po.id)}
                      className={`cursor-pointer hover:bg-slate-50 ${selected?.id === po.id ? 'bg-[#EBF1FA]' : ''}`}
                    >
                      <td className={`px-3 ${rowPy} font-medium text-slate-900`}>
                        {po.documentNumber ?? po.draftNumber}
                      </td>
                      <td className={`px-3 ${rowPy}`}>
                        <StatusBadge status={po.status} />
                      </td>
                      <td className={`px-3 ${rowPy} text-right tabular-nums text-slate-900`}>
                        {po.currencyCode} {po.totalAmount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Document Actions & Chain">
          {selected ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  {selected.documentNumber ?? selected.draftNumber}
                </span>
                <StatusBadge status={selected.status} />
              </div>
              <div className="text-xs text-slate-600">
                Version: <code>v{selected.version}</code> • Total:{' '}
                <strong className="tabular-nums">
                  {selected.currencyCode} {selected.totalAmount}
                </strong>
              </div>
              <div className="flex flex-wrap gap-2">
                {selected.status === 'DRAFT' && (
                  <Button
                    size="sm"
                    onClick={() => actionMutation.mutate({ id: selected.id, action: 'submit' })}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('po.submitAction')}</span>
                  </Button>
                )}
                {selected.status === 'SUBMITTED' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => actionMutation.mutate({ id: selected.id, action: 'approve' })}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('po.approveAction')}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        actionMutation.mutate({
                          id: selected.id,
                          action: 'reject',
                          body: { reason: 'Returned for revision' },
                        })
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('po.rejectAction')}</span>
                    </Button>
                  </>
                )}
                {selected.status === 'APPROVED' && (
                  <Button
                    size="sm"
                    onClick={() => actionMutation.mutate({ id: selected.id, action: 'post' })}
                  >
                    <BookCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('po.postAction')}</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select a Purchase Order to view actions.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
