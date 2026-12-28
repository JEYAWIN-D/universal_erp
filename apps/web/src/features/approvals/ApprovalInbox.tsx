import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Check, GitBranch, Inbox, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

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
        body: JSON.stringify(action === 'reject' ? { reason: 'Rejected from Approvals Inbox' } : {}),
      }),
    onSuccess: (_data, vars) => {
      setActionError(null);
      setActionSuccess(`Purchase Order ${vars.action === 'approve' ? 'approved' : 'rejected'} successfully.`);
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox-count'] });
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err) => {
      setActionSuccess(null);
      const detail = err instanceof ApiClientError ? err.problem.detail : 'Approval action failed.';
      setActionError(
        err instanceof ApiClientError && err.problem.status === 403
          ? `${detail} (Segregation of Duties: sign in as a second approver such as approver@dasaerp.com / dasaerp to approve your own submission.)`
          : detail,
      );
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
    onSuccess: (_data, vars) => {
      setActionError(null);
      setActionSuccess(`Workflow item ${vars.decision === 'APPROVE' ? 'approved' : 'rejected'} successfully.`);
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox'] });
      void queryClient.invalidateQueries({ queryKey: ['approvals-inbox-count'] });
      void queryClient.invalidateQueries({ queryKey: ['workflow-matrix'] });
    },
    onError: (err) => {
      setActionSuccess(null);
      const detail = err instanceof ApiClientError ? err.problem.detail : 'Approval action failed.';
      setActionError(
        err instanceof ApiClientError && err.problem.status === 403
          ? `${detail} (Segregation of Duties: sign in as a second approver such as approver@dasaerp.com / dasaerp to approve your own submission.)`
          : detail,
      );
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

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {actionSuccess}
        </div>
      )}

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
                      disabled={decidePo.isPending || decideGeneric.isPending}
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
                      disabled={decidePo.isPending || decideGeneric.isPending}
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
