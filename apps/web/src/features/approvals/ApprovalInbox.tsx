import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Check, GitBranch, Inbox, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';
import { WorkflowMatrix } from './WorkflowMatrix.js';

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
  const [tab, setTab] = useState<'inbox' | 'matrix'>('inbox');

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

  const decideGeneric = useMutation({
    mutationFn: ({ instanceId, decision }: { instanceId: string; decision: 'APPROVE' | 'REJECT' }) =>
      apiFetch(`/api/v1/approvals/${instanceId}/decide`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          decision,
          comment: decision === 'REJECT' ? 'Rejected from Approvals Inbox' : 'Approved from Approvals Inbox',
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['workflow-matrix'] });
    },
  });

  const items = inboxQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Approvals Inbox &amp; Workflow Matrix</h1>
          <p className="text-sm text-slate-600">
            Pending workflow approvals across modules and configurable multi-step approval rules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={tab === 'inbox' ? 'primary' : 'secondary'}
            onClick={() => setTab('inbox')}
          >
            <Inbox className="h-4 w-4" aria-hidden="true" />
            <span>Pending Inbox ({items.length})</span>
          </Button>
          <Button
            size="sm"
            variant={tab === 'matrix' ? 'primary' : 'secondary'}
            onClick={() => setTab('matrix')}
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            <span>Workflow Matrix</span>
          </Button>
        </div>
      </div>

      {tab === 'matrix' ? (
        <WorkflowMatrix token={token} />
      ) : (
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
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        item.documentType === 'PURCHASE_ORDER'
                          ? decidePo.mutate({ docId: item.documentId, action: 'approve' })
                          : decideGeneric.mutate({ instanceId: item.id, decision: 'APPROVE' })
                      }
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        item.documentType === 'PURCHASE_ORDER'
                          ? decidePo.mutate({ docId: item.documentId, action: 'reject' })
                          : decideGeneric.mutate({ instanceId: item.id, decision: 'REJECT' })
                      }
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
