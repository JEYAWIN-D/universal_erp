import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Check, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';

interface ApprovalInstanceDTO {
  id: string;
  documentType: string;
  documentId: string;
  status: 'SUBMITTED' | 'UNDER_REVIEW';
  createdAt: string;
  steps: Array<{ id: string; stepOrder: number; requiredPermission: string; status: string }>;
}

export function ApprovalInbox({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const inboxQuery = useQuery({
    queryKey: ['approvals-inbox'],
    queryFn: () => apiFetch<ApprovalInstanceDTO[]>('/api/v1/approvals/inbox', { token }),
    enabled: Boolean(token),
  });

  const decidePo = useMutation({
    mutationFn: ({ docId, action }: { docId: string; action: 'approve' | 'reject' }) =>
      apiFetch(`/api/v1/purchase-orders/${docId}/${action}`, {
        method: 'POST',
        token,
        body: action === 'reject' ? JSON.stringify({ reason: 'Rejected from Approvals Inbox' }) : undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
  });

  const items = inboxQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Approvals Inbox</h1>
        <p className="text-sm text-slate-600">
          Pending workflow approvals across modules. Maker-checker rules are enforced server-side.
        </p>
      </div>

      <Card title={`Pending Items (${items.length})`}>
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">You have no pending approvals.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{item.documentType}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div className="font-mono text-xs text-slate-500">Document ID: {item.documentId}</div>
                </div>
                {item.documentType === 'PURCHASE_ORDER' && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => decidePo.mutate({ docId: item.documentId, action: 'approve' })}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => decidePo.mutate({ docId: item.documentId, action: 'reject' })}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
