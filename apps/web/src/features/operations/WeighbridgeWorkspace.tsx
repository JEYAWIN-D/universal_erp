import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, StatusBadge } from '@custom-erp/ui';
import { Lock, Plus, Scale, ShieldAlert, Truck } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api.js';

interface WeighbridgeScale {
  id: string;
  code: string;
  name: string;
  location: string | null;
  capacityKg: string;
  unitCode: string;
}

interface WeighmentTicket {
  id: string;
  ticketNumber: string;
  direction: 'INWARD' | 'OUTWARD';
  vehicleNo: string;
  driverName: string | null;
  grossWeight: string | null;
  tareWeight: string | null;
  netWeight: string | null;
  unitCode: string;
  status: string;
  weightLocked: boolean;
  corrections: Array<{
    id: string;
    originalNet: string;
    correctedNet: string;
    reason: string;
    status: string;
  }>;
}

export function WeighbridgeWorkspace({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [scaleCode, setScaleCode] = useState('');
  const [scaleName, setScaleName] = useState('');
  const [direction, setDirection] = useState<'INWARD' | 'OUTWARD'>('INWARD');
  const [vehicleNo, setVehicleNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [selectedScaleId, setSelectedScaleId] = useState('');
  const [grossMap, setGrossMap] = useState<Record<string, string>>({});
  const [tareMap, setTareMap] = useState<Record<string, string>>({});
  const [corrReasonMap, setCorrReasonMap] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: ['org-companies'],
    queryFn: () =>
      apiFetch<Array<{ id: string; branches: Array<{ id: string }> }>>('/api/v1/org/companies', { token }),
    enabled: Boolean(token),
  });

  const scalesQuery = useQuery({
    queryKey: ['weighbridge-scales'],
    queryFn: () => apiFetch<WeighbridgeScale[]>('/api/v1/weighbridge/scales', { token }),
    enabled: Boolean(token),
  });

  const ticketsQuery = useQuery({
    queryKey: ['weighbridge-tickets'],
    queryFn: () => apiFetch<WeighmentTicket[]>('/api/v1/weighbridge/tickets', { token }),
    enabled: Boolean(token),
  });

  const companies = companiesQuery.data?.data ?? [];
  const companyId = companies[0]?.id ?? '';
  const branchId = companies[0]?.branches?.[0]?.id ?? '';
  const scales = scalesQuery.data?.data ?? [];
  const effectiveScaleId = selectedScaleId || scales[0]?.id || '';
  const tickets = ticketsQuery.data?.data ?? [];

  const createScale = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/weighbridge/scales', {
        method: 'POST',
        token,
        body: JSON.stringify({ branchId, code: scaleCode, name: scaleName }),
      }),
    onSuccess: () => {
      setScaleCode('');
      setScaleName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['weighbridge-scales'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Failed to create scale.'),
  });

  const createGateEntry = useMutation({
    mutationFn: () =>
      apiFetch('/api/v1/weighbridge/tickets/gate-entry', {
        method: 'POST',
        token,
        body: JSON.stringify({
          companyId,
          weighbridgeId: effectiveScaleId,
          direction,
          vehicleNo,
          driverName: driverName || undefined,
        }),
      }),
    onSuccess: () => {
      setVehicleNo('');
      setDriverName('');
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['weighbridge-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Gate entry failed.'),
  });

  const recordWeight = useMutation({
    mutationFn: ({ id, grossWeight, tareWeight }: { id: string; grossWeight?: string; tareWeight?: string }) =>
      apiFetch(`/api/v1/weighbridge/tickets/${id}/weight`, {
        method: 'POST',
        token,
        body: JSON.stringify({ grossWeight, tareWeight }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['weighbridge-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Weight capture failed.'),
  });

  const requestCorrection = useMutation({
    mutationFn: ({ id, correctedGross, correctedTare, reason }: { id: string; correctedGross: string; correctedTare: string; reason: string }) =>
      apiFetch(`/api/v1/weighbridge/tickets/${id}/corrections`, {
        method: 'POST',
        token,
        body: JSON.stringify({ correctedGross, correctedTare, reason }),
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['weighbridge-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Correction request failed.'),
  });

  const approveCorrection = useMutation({
    mutationFn: (correctionId: string) =>
      apiFetch(`/api/v1/weighbridge/corrections/${correctionId}/approve`, {
        method: 'POST',
        token,
      }),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['weighbridge-tickets'] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.problem.detail : 'Approval failed.'),
  });

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-[6px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Weighbridge Scales">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              value={scaleCode}
              onChange={(e) => setScaleCode(e.target.value)}
              placeholder="Scale Code (e.g. WB-01)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={scaleName}
              onChange={(e) => setScaleName(e.target.value)}
              placeholder="Scale Name (e.g. Main Gate 80T)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <Button
              className="min-h-[44px]"
              disabled={!branchId || !scaleCode || !scaleName}
              onClick={() => createScale.mutate()}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Scale</span>
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {scales.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                <Scale className="h-3.5 w-3.5 text-[#1F4E9D]" aria-hidden="true" />
                {s.code} — {s.name} ({s.capacityKg} {s.unitCode})
              </span>
            ))}
          </div>
        </Card>

        <Card title="Vehicle Gate Entry">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={effectiveScaleId}
              onChange={(e) => setSelectedScaleId(e.target.value)}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="">Select Scale</option>
              {scales.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'INWARD' | 'OUTWARD')}
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            >
              <option value="INWARD">Inward (Supplier / GRN)</option>
              <option value="OUTWARD">Outward (Customer Dispatch)</option>
            </select>
            <input
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              placeholder="Vehicle No (e.g. TN-43-AB-1234)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
            <input
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Driver Name (optional)"
              className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
            />
          </div>
          <Button
            className="mt-3 min-h-[44px]"
            disabled={!companyId || !effectiveScaleId || !vehicleNo}
            onClick={() => createGateEntry.mutate()}
          >
            <Truck className="h-4 w-4" aria-hidden="true" />
            <span>Create Gate Entry</span>
          </Button>
        </Card>
      </div>

      <Card title={`Weighment Tickets (${tickets.length})`}>
        {tickets.length === 0 ? (
          <p className="text-sm text-slate-600">No weighment tickets recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => {
              const gVal = grossMap[t.id] ?? t.grossWeight ?? '';
              const tareVal = tareMap[t.id] ?? t.tareWeight ?? '';
              const previewNet =
                gVal && tareVal && !Number.isNaN(Number(gVal)) && !Number.isNaN(Number(tareVal))
                  ? (Number(gVal) - Number(tareVal)).toFixed(3)
                  : t.netWeight ?? '—';

              return (
                <div key={t.id} className="rounded-[6px] border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">{t.ticketNumber}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {t.direction}
                      </span>
                      <span className="text-sm font-medium text-slate-800">{t.vehicleNo}</span>
                      <StatusBadge status={t.status} />
                      {t.weightLocked && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                          <Lock className="h-3 w-3" aria-hidden="true" /> Locked
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-700">
                      Net = {previewNet} {t.unitCode}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="number"
                      inputMode="decimal"
                      value={gVal}
                      onChange={(e) => setGrossMap((m) => ({ ...m, [t.id]: e.target.value }))}
                      placeholder="Gross Weight (kg)"
                      className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      value={tareVal}
                      onChange={(e) => setTareMap((m) => ({ ...m, [t.id]: e.target.value }))}
                      placeholder="Tare Weight (kg)"
                      className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
                    />
                    {!t.weightLocked ? (
                      <Button
                        className="min-h-[44px]"
                        disabled={!gVal && !tareVal}
                        onClick={() =>
                          recordWeight.mutate({
                            id: t.id,
                            grossWeight: gVal || undefined,
                            tareWeight: tareVal || undefined,
                          })
                        }
                      >
                        <Scale className="h-4 w-4" aria-hidden="true" />
                        <span>Capture &amp; Lock Weight</span>
                      </Button>
                    ) : (
                      <>
                        <input
                          value={corrReasonMap[t.id] ?? ''}
                          onChange={(e) => setCorrReasonMap((m) => ({ ...m, [t.id]: e.target.value }))}
                          placeholder="Correction reason (mandatory)"
                          className="min-h-[44px] rounded-[6px] border border-slate-200 px-3 text-sm"
                        />
                        <Button
                          variant="secondary"
                          className="min-h-[44px]"
                          disabled={!gVal || !tareVal || !(corrReasonMap[t.id] ?? '').trim()}
                          onClick={() =>
                            requestCorrection.mutate({
                              id: t.id,
                              correctedGross: gVal,
                              correctedTare: tareVal,
                              reason: corrReasonMap[t.id] ?? '',
                            })
                          }
                        >
                          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                          <span>Request Correction</span>
                        </Button>
                      </>
                    )}
                  </div>

                  {t.corrections?.length > 0 && (
                    <div className="space-y-1 border-t border-slate-100 pt-2">
                      {t.corrections.map((c) => (
                        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span>
                            Correction: {c.originalNet} → <strong>{c.correctedNet}</strong> ({c.reason})
                          </span>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={c.status} />
                            {c.status === 'PENDING' && (
                              <Button size="sm" onClick={() => approveCorrection.mutate(c.id)}>
                                Approve Correction
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
