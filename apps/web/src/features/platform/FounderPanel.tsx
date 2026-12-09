import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { ShieldAlert, Plus, Rocket, RotateCcw, KeyRound } from 'lucide-react';
import { apiFetch } from '../../lib/api.js';

interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  status: string;
  primaryCountry: string;
  defaultCurrency: string;
  configVersions: Array<{ id: string; versionNo: number; status: string }>;
}

export function FounderPanel({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [bgReason, setBgReason] = useState('');
  const [bgTicket, setBgTicket] = useState('');

  const tenantsQuery = useQuery({
    queryKey: ['platform-tenants'],
    queryFn: () => apiFetch<TenantSummary[]>('/api/v1/platform/tenants', { token }),
    enabled: Boolean(token),
  });

  const createTenant = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/platform/tenants', {
        method: 'POST',
        token,
        body: JSON.stringify({
          slug,
          name,
          primaryCountry: 'IN',
          defaultCurrency: 'INR',
          timezone: 'Asia/Kolkata',
          planCode: 'GROWTH',
          enabledModules: ['org', 'config', 'workflow', 'audit', 'finance', 'procurement'],
        }),
      }),
    onSuccess: () => {
      setSlug('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['platform-tenants'] });
    },
  });

  const publishConfig = useMutation({
    mutationFn: ({ tenantId, versionId }: { tenantId: string; versionId: string }) =>
      apiFetch(`/api/v1/platform/tenants/${tenantId}/config-versions/${versionId}/publish`, {
        method: 'POST',
        token,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['platform-tenants'] }),
  });

  const rollbackConfig = useMutation({
    mutationFn: ({ tenantId, versionId }: { tenantId: string; versionId: string }) =>
      apiFetch(`/api/v1/platform/tenants/${tenantId}/config-versions/${versionId}/rollback`, {
        method: 'POST',
        token,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['platform-tenants'] }),
  });

  const grantBreakGlass = useMutation({
    mutationFn: (tenantId: string) =>
      apiFetch(`/api/v1/platform/tenants/${tenantId}/break-glass`, {
        method: 'POST',
        token,
        body: JSON.stringify({
          reason: bgReason,
          ticketId: bgTicket,
          durationHours: 4,
          allowRestrictedFields: false,
        }),
      }),
    onSuccess: () => {
      setBgReason('');
      setBgTicket('');
    },
  });

  const tenants = tenantsQuery.data?.data ?? [];
  const selected = tenants.find((t) => t.id === selectedTenantId) ?? tenants[0] ?? null;

  return (
    <div className="space-y-4">
      <div
        role="status"
        className="flex items-center gap-3 rounded-[8px] border border-violet-300 bg-[#6D28D9] px-4 py-3 text-sm font-medium text-white"
      >
        <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>
          PLATFORM MODE — Founder Control Panel. Default view is metadata &amp; usage only; tenant data requires audited Break-Glass access.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Create Client Tenant">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Client Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nilgiri Tea Estates"
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tenant Slug</label>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. nilgiri-estates"
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <Button
              onClick={() => createTenant.mutate()}
              disabled={!token || !slug || !name || createTenant.isPending}
              className="w-full bg-[#6D28D9] hover:bg-violet-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Provision Client ERP</span>
            </Button>
          </div>
        </Card>

        <Card title="Client ERP Instances" className="lg:col-span-2">
          {!token ? (
            <p className="text-sm text-slate-600">Authenticate as Platform Founder to manage client tenants.</p>
          ) : tenants.length === 0 ? (
            <p className="text-sm text-slate-600">No tenants provisioned yet.</p>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2">Slug</th>
                      <th className="px-3 py-2">Country / CCY</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {tenants.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTenantId(t.id)}
                        className={`cursor-pointer hover:bg-slate-50 ${selected?.id === t.id ? 'bg-violet-50' : ''}`}
                      >
                        <td className="px-3 py-2 font-medium text-slate-900">{t.name}</td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-600">{t.slug}</td>
                        <td className="px-3 py-2 text-slate-700">{t.primaryCountry} / {t.defaultCurrency}</td>
                        <td className="px-3 py-2 text-xs font-medium text-emerald-700">{t.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selected && (
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-3 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase text-slate-500">Configuration Versions</h3>
                    <ul className="mt-2 space-y-2">
                      {selected.configVersions.map((cv) => (
                        <li key={cv.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs">
                          <span>v{cv.versionNo} — <strong>{cv.status}</strong></span>
                          <div className="flex gap-1.5">
                            {cv.status === 'DRAFT' && (
                              <Button
                                size="sm"
                                onClick={() => publishConfig.mutate({ tenantId: selected.id, versionId: cv.id })}
                              >
                                <Rocket className="h-3 w-3" aria-hidden="true" />
                                <span>Publish</span>
                              </Button>
                            )}
                            {cv.status === 'SUPERSEDED' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => rollbackConfig.mutate({ tenantId: selected.id, versionId: cv.id })}
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Rollback</span>
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase text-slate-500">Break-Glass Access (4h Read-Only)</h3>
                    <div className="mt-2 space-y-2">
                      <input
                        value={bgTicket}
                        onChange={(e) => setBgTicket(e.target.value)}
                        placeholder="Support Ticket ID (e.g. SUP-1042)"
                        className="w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={bgReason}
                        onChange={(e) => setBgReason(e.target.value)}
                        placeholder="Written reason (logged to client audit trail)"
                        className="w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!bgTicket || bgReason.length < 10}
                        onClick={() => grantBreakGlass.mutate(selected.id)}
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Request Break-Glass Grant</span>
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
