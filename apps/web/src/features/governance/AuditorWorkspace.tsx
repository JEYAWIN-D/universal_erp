import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { Plus, CheckCircle2, Activity } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface EngagementDTO {
  id: string;
  title: string;
  periodCode: string;
  scopeModule: string;
  status: string;
  findings: Array<{ id: string; severity: string; title: string; status: string }>;
}

export function AuditorWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [scopeModule, setScopeModule] = useState('finance');
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });
  const companyId = companiesQuery.data?.data?.[0]?.id ?? '';

  const engagementsQuery = useQuery({
    queryKey: ['governance-engagements'],
    queryFn: () => apiFetch<EngagementDTO[]>('/api/v1/governance/engagements', { token }),
    enabled: Boolean(token),
  });

  const healthQuery = useQuery({
    queryKey: ['governance-system-health'],
    queryFn: () =>
      apiFetch<{
        status: string;
        dbLatencyMs: number;
        uptimeSeconds: number;
        memoryRssMb: number;
        outbox: { pending: number; failed: number };
        devices: { active: number; staleUnsynced24h: number };
        storedFiles: number;
        securityEvents24h: number;
      }>('/api/v1/governance/system-health', { token }),
    enabled: Boolean(token),
  });

  const createEngagement = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/governance/engagements', {
        method: 'POST',
        token,
        body: JSON.stringify({ companyId, periodCode: '2026-12', title, scopeModule }),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['governance-engagements'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create engagement.'),
  });

  const signOff = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/v1/governance/engagements/${id}/sign-off`, { method: 'POST', token }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['governance-engagements'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Sign-off blocked.'),
  });

  const engagements = engagementsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">R3 Auditor Workspace &amp; Governance</h1>
        <p className="text-sm text-slate-600">
          Read-only scoped audit engagements, sampling, findings &amp; CAPA tracking, OIDC/SAML SSO, and mobile delta readiness.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <Card title="Plan New Audit Engagement">
        <div className="flex flex-wrap gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Engagement Title (e.g. FY26 Q3 Statutory Audit)"
            className="flex-1 min-w-[240px] rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
          />
          <select value={scopeModule} onChange={(e) => setScopeModule(e.target.value)} className="rounded-[6px] border border-slate-200 px-3 py-2 text-sm">
            <option value="finance">Finance</option>
            <option value="procurement">Procurement</option>
            <option value="inventory">Inventory</option>
            <option value="hrms">HRMS &amp; Payroll</option>
          </select>
          <Button onClick={() => createEngagement.mutate()} disabled={!companyId || !title}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Engagement</span>
          </Button>
        </div>
      </Card>

      <Card title="Audit Engagements">
        {engagements.length === 0 ? (
          <p className="text-sm text-slate-600">No audit engagements created yet.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {engagements.map((e) => (
              <div key={e.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <div className="font-medium text-slate-900">{e.title}</div>
                  <div className="text-xs text-slate-500">
                    Scope: {e.scopeModule} • Period: {e.periodCode} • Status: <strong>{e.status}</strong> • Findings: {e.findings.length}
                  </div>
                </div>
                {e.status !== 'SIGNED_OFF' && (
                  <Button size="sm" variant="secondary" onClick={() => signOff.mutate(e.id)}>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Off</span>
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {healthQuery.data?.data && (
        <Card title="System Health & Observability">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded border border-slate-200 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Activity className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>API &amp; DB Health</span>
              </div>
              <div className="mt-1 text-slate-600">Status: <strong>{healthQuery.data.data.status}</strong></div>
              <div className="text-slate-600">DB Latency: {healthQuery.data.data.dbLatencyMs} ms</div>
              <div className="text-slate-600">Memory: {healthQuery.data.data.memoryRssMb} MB</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Outbox Job Queue</div>
              <div className="mt-1 text-slate-600">Pending: {healthQuery.data.data.outbox.pending}</div>
              <div className="text-slate-600">Failed (DLQ): {healthQuery.data.data.outbox.failed}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Devices &amp; Sync</div>
              <div className="mt-1 text-slate-600">Active Sessions: {healthQuery.data.data.devices.active}</div>
              <div className="text-slate-600">Stale (&gt;24h): {healthQuery.data.data.devices.staleUnsynced24h}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">Storage &amp; Security</div>
              <div className="mt-1 text-slate-600">Stored Files: {healthQuery.data.data.storedFiles}</div>
              <div className="text-slate-600">Security Alerts (24h): {healthQuery.data.data.securityEvents24h}</div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
