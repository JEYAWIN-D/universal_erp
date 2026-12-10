import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card } from '@custom-erp/ui';
import { ShieldAlert, Plus, Rocket, RotateCcw, KeyRound, PauseCircle, PlayCircle, Edit2 } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  status: string;
  primaryCountry: string;
  defaultCurrency: string;
  industry?: string | null;
  taxRegistrationNo?: string | null;
  primaryContactName?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  configVersions: Array<{ id: string; versionNo: number; status: string }>;
}

const ALL_MODULES = ['org', 'config', 'workflow', 'audit', 'finance', 'procurement', 'inventory', 'sales', 'hrms', 'reporting', 'files', 'notifications'];

export function FounderPanel({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [primaryCountry, setPrimaryCountry] = useState('IN');
  const [defaultCurrency, setDefaultCurrency] = useState('INR');
  const [planCode, setPlanCode] = useState('GROWTH');
  const [industry, setIndustry] = useState('');
  const [taxRegistrationNo, setTaxRegistrationNo] = useState('');
  const [primaryContactName, setPrimaryContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [selectedModules, setSelectedModules] = useState<string[]>(['org', 'config', 'workflow', 'audit', 'finance', 'procurement']);
  const [bgReason, setBgReason] = useState('');
  const [bgTicket, setBgTicket] = useState('');
  const [error, setError] = useState<string | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['platform-tenants'],
    queryFn: () => apiFetch<TenantSummary[]>('/api/v1/platform/tenants', { token }),
    enabled: Boolean(token),
  });

  const createTenant = useMutation({
    mutationFn: () => {
      const payload = {
        name,
        primaryCountry,
        defaultCurrency,
        timezone: 'Asia/Kolkata',
        industry: industry || undefined,
        taxRegistrationNo: taxRegistrationNo || undefined,
        primaryContactName: primaryContactName || undefined,
        phone: phone || undefined,
        email: email || undefined,
      };
      if (editingTenantId) {
        return apiFetch(`/api/v1/platform/tenants/${editingTenantId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/api/v1/platform/tenants', {
        method: 'POST',
        token,
        body: JSON.stringify({
          ...payload,
          slug,
          planCode,
          enabledModules: selectedModules,
        }),
      });
    },
    onSuccess: () => {
      setSlug('');
      setName('');
      setIndustry('');
      setTaxRegistrationNo('');
      setPrimaryContactName('');
      setPhone('');
      setEmail('');
      setEditingTenantId(null);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['platform-tenants'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to save client.'),
  });

  const setTenantStatus = useMutation({
    mutationFn: ({ tenantId, status }: { tenantId: string; status: 'ACTIVE' | 'SUSPENDED' }) =>
      apiFetch(`/api/v1/platform/tenants/${tenantId}/status`, {
        method: 'POST',
        token,
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['platform-tenants'] }),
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

      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[8px] border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Total Clients</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{tenants.length}</div>
        </div>
        <div className="rounded-[8px] border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Active Clients</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
            {tenants.filter((t) => t.status === 'ACTIVE').length}
          </div>
        </div>
        <div className="rounded-[8px] border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Suspended</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
            {tenants.filter((t) => t.status === 'SUSPENDED').length}
          </div>
        </div>
        <div className="rounded-[8px] border border-slate-200 bg-white p-3.5">
          <div className="text-xs font-medium text-slate-500">Published Configs</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#6D28D9]">
            {tenants.reduce((acc, t) => acc + t.configVersions.filter((v) => v.status === 'PUBLISHED').length, 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="ERP Product Builder — New Client">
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
                disabled={Boolean(editingTenantId)}
                placeholder="e.g. nilgiri-estates"
                className="mt-1 w-full rounded-[6px] border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="Industry (e.g. Manufacturing)" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input value={taxRegistrationNo} onChange={(e) => setTaxRegistrationNo(e.target.value)} placeholder="Tax / GST Reg #" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input value={primaryContactName} onChange={(e) => setPrimaryContactName(e.target.value)} placeholder="Primary Contact" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Contact Email" className="col-span-2 rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Country</label>
                <input value={primaryCountry} onChange={(e) => setPrimaryCountry(e.target.value.toUpperCase())} maxLength={2} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm uppercase" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Currency</label>
                <input value={defaultCurrency} onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())} maxLength={3} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2.5 py-1.5 text-sm uppercase" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Plan</label>
                <select value={planCode} onChange={(e) => setPlanCode(e.target.value)} className="mt-1 w-full rounded-[6px] border border-slate-200 px-2 py-1.5 text-sm">
                  <option value="STARTER">STARTER</option>
                  <option value="GROWTH">GROWTH</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Enabled Modules</label>
              <div className="mt-1 grid grid-cols-2 gap-1.5 text-xs">
                {ALL_MODULES.map((m) => (
                  <label key={m} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={selectedModules.includes(m)}
                      onChange={(e) =>
                        setSelectedModules(
                          e.target.checked
                            ? [...selectedModules, m]
                            : selectedModules.filter((x) => x !== m),
                        )
                      }
                    />
                    <span className="capitalize">{m}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              {editingTenantId && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditingTenantId(null);
                    setSlug('');
                    setName('');
                  }}
                >
                  Cancel
                </Button>
              )}
              <Button
                onClick={() => createTenant.mutate()}
                disabled={!token || (!editingTenantId && !slug) || !name || createTenant.isPending}
                className="w-full bg-[#6D28D9] hover:bg-violet-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingTenantId ? 'Save Client Changes' : 'Provision Client ERP'}</span>
              </Button>
            </div>
          </div>
        </Card>

        <Card title="Client ERP Instances" className="lg:col-span-2">
          {tenants.length === 0 ? (
            <p className="text-sm text-slate-600">No tenants provisioned yet.</p>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Client</th>
                      <th className="px-3 py-2">Slug</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Lifecycle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {tenants.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTenantId(t.id)}
                        className={`cursor-pointer hover:bg-slate-50 ${selected?.id === t.id ? 'bg-violet-50' : ''}`}
                      >
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{t.name}</div>
                          {t.industry && <div className="text-xs text-slate-500">{t.industry}</div>}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-600">{t.slug}</td>
                        <td className="px-3 py-2 text-xs font-medium">{t.status}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTenantId(t.id);
                                setSlug(t.slug);
                                setName(t.name);
                                setPrimaryCountry(t.primaryCountry);
                                setDefaultCurrency(t.defaultCurrency);
                                setIndustry(t.industry ?? '');
                                setTaxRegistrationNo(t.taxRegistrationNo ?? '');
                                setPrimaryContactName(t.primaryContactName ?? '');
                                setPhone(t.phone ?? '');
                                setEmail(t.email ?? '');
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </Button>
                          {t.status === 'ACTIVE' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTenantStatus.mutate({ tenantId: t.id, status: 'SUSPENDED' });
                              }}
                            >
                              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Suspend</span>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTenantStatus.mutate({ tenantId: t.id, status: 'ACTIVE' });
                              }}
                            >
                              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Activate</span>
                            </Button>
                          )}
                          </div>
                        </td>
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
