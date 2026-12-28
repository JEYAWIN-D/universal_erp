import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { AlertOctagon, ArrowLeft, ArrowRight, GitCommit, Search } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface TraceResult {
  traceCode: string;
  events: Array<{
    id: string;
    traceCode: string;
    entityType: string;
    action: string;
    locationCode: string | null;
    qty: string | null;
    uomCode: string | null;
    deviceTime: string;
  }>;
  backwardParents: Array<{ id: string; parentTraceCode: string; linkType: string; qty: string | null }>;
  forwardChildren: Array<{ id: string; childTraceCode: string; linkType: string; qty: string | null }>;
}

export function TraceabilityWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [inputCode, setInputCode] = useState('FG-001');
  const [activeCode, setActiveCode] = useState('');
  const [recallReason, setRecallReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const traceQuery = useQuery({
    queryKey: ['trace-genealogy', activeCode],
    queryFn: () => apiFetch<TraceResult>(`/api/v1/trace/${encodeURIComponent(activeCode)}`, { token }),
    enabled: Boolean(token && activeCode),
  });

  const recallsQuery = useQuery({
    queryKey: ['trace-recalls'],
    queryFn: () =>
      apiFetch<Array<{ id: string; recallNumber: string; traceCode: string; reason: string; blockedStockQty: string; status: string }>>(
        '/api/v1/trace/recalls/list',
        { token },
      ),
    enabled: Boolean(token),
  });

  const jobWorkQuery = useQuery({
    queryKey: ['trace-jobwork'],
    queryFn: () =>
      apiFetch<Array<{ id: string; challanNumber: string; qtySent: string; qtyReceived: string; status: string; isOverdue: boolean }>>(
        '/api/v1/trace/job-work/orders',
        { token },
      ),
    enabled: Boolean(token),
  });

  const recallMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/trace/recalls', {
        method: 'POST',
        token,
        body: JSON.stringify({ traceCode: activeCode || inputCode, reason: recallReason, severity: 'CRITICAL' }),
      }),
    onSuccess: () => {
      setRecallReason('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['trace-recalls'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-balances'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Recall initiation failed.'),
  });

  const data = traceQuery.data?.data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Product Genealogy &amp; Traceability</h1>
        <p className="text-sm text-slate-600">
          Scan or enter any Batch, Lot, Serial, Production Order, or Shipment ID to trace forward and backward.
        </p>
      </div>

      <Card title="Trace Lookup & Recall Action">
        {error && (
          <div role="alert" className="mb-3 rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            placeholder="Enter Batch / Serial / Lot / Trace Code (e.g. RM-001, FG-001)"
            className="min-h-[44px] flex-1 rounded-[6px] border border-slate-200 px-3 font-mono text-sm"
          />
          <Button
            className="min-h-[44px]"
            disabled={!inputCode.trim()}
            onClick={() => setActiveCode(inputCode.trim().toUpperCase())}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Trace Genealogy</span>
          </Button>
          <input
            value={recallReason}
            onChange={(e) => setRecallReason(e.target.value)}
            placeholder="Recall reason (if initiating recall)"
            className="min-h-[44px] flex-1 rounded-[6px] border border-slate-200 px-3 text-sm"
          />
          <Button
            variant="danger"
            className="min-h-[44px]"
            disabled={!inputCode.trim() || !recallReason.trim()}
            onClick={() => recallMutation.mutate()}
          >
            <AlertOctagon className="h-4 w-4" aria-hidden="true" />
            <span>Block &amp; Recall</span>
          </Button>
        </div>
      </Card>

      {data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card title={`Backward Sources (${data.backwardParents.length})`}>
            {data.backwardParents.length === 0 ? (
              <p className="text-xs text-slate-500">No upstream parent batches linked.</p>
            ) : (
              <div className="space-y-2">
                {data.backwardParents.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setInputCode(p.parentTraceCode);
                      setActiveCode(p.parentTraceCode);
                    }}
                    className="flex w-full items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-1.5 font-mono font-semibold text-[#1F4E9D]">
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      {p.parentTraceCode}
                    </span>
                    <StatusBadge status={p.linkType} />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Timeline for ${data.traceCode} (${data.events.length})`}>
            {data.events.length === 0 ? (
              <p className="text-xs text-slate-500">No trace events recorded for this code yet.</p>
            ) : (
              <div className="space-y-2">
                {data.events.map((ev) => (
                  <div key={ev.id} className="rounded border border-slate-200 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1 font-semibold text-slate-900">
                        <GitCommit className="h-3.5 w-3.5 text-[#1F4E9D]" aria-hidden="true" />
                        {ev.action}
                      </span>
                      <span className="font-mono text-slate-500">
                        {new Date(ev.deviceTime).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-600">
                      {ev.entityType} {ev.locationCode ? `• ${ev.locationCode}` : ''}{' '}
                      {ev.qty ? `• Qty: ${ev.qty} ${ev.uomCode ?? ''}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Forward Usage / Shipments (${data.forwardChildren.length})`}>
            {data.forwardChildren.length === 0 ? (
              <p className="text-xs text-slate-500">No downstream children or dispatches linked.</p>
            ) : (
              <div className="space-y-2">
                {data.forwardChildren.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setInputCode(c.childTraceCode);
                      setActiveCode(c.childTraceCode);
                    }}
                    className="flex w-full items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50"
                  >
                    <span className="font-mono font-semibold text-[#1F4E9D]">{c.childTraceCode}</span>
                    <span className="flex items-center gap-1.5">
                      <StatusBadge status={c.linkType} />
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={`Recall Cases (${recallsQuery.data?.data?.length ?? 0})`}>
          <div className="divide-y divide-slate-200 text-xs">
            {(recallsQuery.data?.data ?? []).map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2">
                <span><strong className="font-mono">{r.recallNumber}</strong> [{r.traceCode}] — {r.reason}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono">Blocked: {r.blockedStockQty}</span>
                  <StatusBadge status={r.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title={`Subcontracting / Job Work Challans (${jobWorkQuery.data?.data?.length ?? 0})`}>
          <div className="divide-y divide-slate-200 text-xs">
            {(jobWorkQuery.data?.data ?? []).map((j) => (
              <div key={j.id} className="flex items-center justify-between py-2">
                <span className="font-mono font-semibold">{j.challanNumber}</span>
                <span>Sent: {j.qtySent} | Recv: {j.qtyReceived}</span>
                <StatusBadge status={j.isOverdue ? 'OVERDUE' : j.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
