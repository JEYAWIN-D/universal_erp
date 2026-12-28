import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { ArrowLeft, ArrowRight, GitCommit, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';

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
  const [inputCode, setInputCode] = useState('FG-001');
  const [activeCode, setActiveCode] = useState('');

  const traceQuery = useQuery({
    queryKey: ['trace-genealogy', activeCode],
    queryFn: () => apiFetch<TraceResult>(`/api/v1/trace/${encodeURIComponent(activeCode)}`, { token }),
    enabled: Boolean(token && activeCode),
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

      <Card title="Trace Lookup">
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
    </div>
  );
}
